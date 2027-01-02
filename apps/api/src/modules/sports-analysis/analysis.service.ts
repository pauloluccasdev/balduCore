import { grantFor, realProvider } from '../consents/ai-consent.js';
import { chartReading, chartSchema } from './chart-reading.js';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { z } from 'zod';
import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import type { Config } from '../../config.js';
import type { IntegrationQueue } from '../activity-processing/queue.js';
import {
  eligible,
  lockRelationship,
  requireEligible,
} from '../garmin-connections/lifecycle.js';
import {
  ALGORITHM_VERSION,
  compare,
  resultSchema,
  segmentSchema,
  type Input,
} from './calculations.js';
import { enqueueAnalysis } from './processing.js';
import { visibleAthleteTurns } from './athlete-assistant.js';
import { series } from './series.js';
const querySchema = z
  .object({
    axis: z.enum(['time', 'distance']).default('time'),
    eventPage: z.coerce.number().int().min(1).max(120).default(1),
    splitLimit: z.coerce.number().int().min(1).max(100).default(5),
    splitPage: z.coerce.number().int().min(1).max(400).default(1),
  })
  .strict();
const comparisonSchema = z
  .object({
    inputRevision: z.number().int().positive(),
    inputHash: z.string().regex(/^[a-f0-9]{64}$/),
    segments: z.array(segmentSchema).length(2),
  })
  .strict();
const turnFields = {
  id: true,
  topic: true,
  message: true,
  answer: true,
  provider: true,
  snapshot: true,
  note: true,
  createdAt: true,
} as const;
export class AnalysisService {
  constructor(
    readonly db: PrismaClient,
    readonly config: Config,
    readonly queue?: IntegrationQueue,
  ) {}
  private async authorized<T>(
    coachId: string,
    id: string,
    action: (tx: Prisma.TransactionClient, input: Input) => Promise<T>,
  ) {
    return this.withActivity(coachId, id, async (tx) => {
      const input = await tx.activity.findUniqueOrThrow({
        where: { id },
        include: {
          samples: { orderBy: { ordinal: 'asc' } },
          splits: { orderBy: { ordinal: 'asc' } },
        },
      });
      return action(tx, input);
    });
  }
  private async withActivity<T>(
    coachId: string,
    id: string,
    action: (
      tx: Prisma.TransactionClient,
      activity: {
        athleteId: string;
        revision: number;
        dataHash: string;
        isSynthetic: boolean;
      },
    ) => Promise<T>,
  ) {
    if (!z.uuid().safeParse(id).success) throw new NotFoundException();
    return this.db.$transaction(
      async (tx) => {
        const where = { id, coachId };
        const seed = await tx.activity.findFirst({
          where,
          select: { athleteId: true, coachId: true },
        });
        if (!seed) throw new NotFoundException();
        await lockRelationship(tx, seed);
        if (!(await eligible(tx, seed))) throw new NotFoundException();
        const activity = await tx.activity.findFirst({
          where: { ...where, athleteId: seed.athleteId },
          select: {
            athleteId: true,
            revision: true,
            dataHash: true,
            isSynthetic: true,
          },
        });
        if (!activity) throw new NotFoundException();
        return action(tx, activity);
      },
      { timeout: 15000 },
    );
  }
  async checkAssistantAccess(coachId: string, id: string) {
    return this.withActivity(coachId, id, async () => true);
  }
  async history(coachId: string, id: string, before?: string) {
    if (before !== undefined && !z.uuid().safeParse(before).success)
      throw new BadRequestException();
    return this.withActivity(coachId, id, async (tx, activity) => {
      const scope = { coachId, athleteId: activity.athleteId };
      const visible = await visibleAthleteTurns(
        tx,
        scope,
        this.config.GARMIN_TOKEN_KEY,
      );
      const where = { ...visible, activityId: id };
      if (
        before &&
        !(await tx.assistantTurn.findFirst({
          where: { ...where, id: before },
          select: { id: true },
        }))
      )
        throw new NotFoundException();
      const items = await tx.assistantTurn.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 11,
        ...(before ? { cursor: { id: before }, skip: 1 } : {}),
        select: {
          id: true,
          topic: true,
          message: true,
          answer: true,
          provider: true,
          snapshot: true,
          note: true,
          createdAt: true,
          revision: true,
          dataHash: true,
        },
      });
      const topics = await tx.assistantTurn.groupBy({
        by: ['topic'],
        where,
        _count: true,
      });
      // Apenas temas de outros treinos do mesmo aluno, sem mensagens ou respostas.
      const recentTopics = before
        ? []
        : await tx.assistantTurn.findMany({
            where: {
              ...visible,
              activityId: { not: id },
              activity: { isSynthetic: activity.isSynthetic },
            },
            select: { topic: true },
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take: 30,
          });
      return {
        contextual:
          !!realProvider(process.env) &&
          !activity.isSynthetic &&
          !!(await grantFor(tx, scope)),
        topics,
        recentTopics: recentTopics.map((row) => row.topic),
        hasMore: items.length > 10,
        items: items
          .slice(0, 10)
          .reverse()
          .map(({ revision, dataHash, ...turn }) => ({
            ...turn,
            outdated:
              revision !== activity.revision || dataHash !== activity.dataHash,
          })),
      };
    });
  }
  async athleteHistory(coachId: string, athleteId: string, raw: unknown) {
    const page = z.coerce
      .number()
      .int()
      .min(1)
      .max(100000)
      .default(1)
      .safeParse(raw);
    if (!page.success || !z.uuid().safeParse(athleteId).success)
      throw new BadRequestException();
    const scope = { coachId, athleteId };
    return this.db.$transaction(async (tx) => {
      const visible = await visibleAthleteTurns(
        tx,
        scope,
        this.config.GARMIN_TOKEN_KEY,
      );
      const topics = await tx.assistantTurn.groupBy({
        by: ['topic'],
        where: visible,
        _count: true,
      });
      const total = await tx.activity.count({
        where: { ...scope, assistantTurns: { some: visible } },
      });
      const current = Math.min(page.data, Math.max(1, Math.ceil(total / 5)));
      const conversations = await tx.assistantTurn.groupBy({
        by: ['activityId'],
        where: visible,
        _count: true,
        orderBy: [{ _max: { createdAt: 'desc' } }, { activityId: 'desc' }],
        take: 5,
        skip: (current - 1) * 5,
      });
      const activities = await tx.activity.findMany({
        where: { ...scope, id: { in: conversations.map((c) => c.activityId) } },
        select: {
          id: true,
          name: true,
          sport: true,
          startedAt: true,
          revision: true,
          dataHash: true,
          isSynthetic: true,
          source: true,
          assistantTurns: {
            where: visible,
            take: 1,
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            select: {
              id: true,
              message: true,
              answer: true,
              provider: true,
              createdAt: true,
              revision: true,
              dataHash: true,
            },
          },
        },
      });
      const general =
        current === 1
          ? await tx.athleteTurn.findFirst({
              where: visible,
              orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
              select: { message: true, createdAt: true },
            })
          : null;
      return {
        general,
        topics,
        total,
        page: current,
        items: conversations.map(({ activityId, _count }) => {
          const { assistantTurns, revision, dataHash, ...activity } =
            activities.find((a) => a.id === activityId)!;
          const [{ revision: savedRevision, dataHash: savedHash, ...turn }] =
            assistantTurns;
          return {
            ...turn,
            activity,
            questionCount: _count,
            outdated: revision !== savedRevision || dataHash !== savedHash,
          };
        }),
      };
    });
  }
  async chartContext(
    coachId: string,
    id: string,
    chart: z.infer<typeof chartSchema>,
    message: string,
  ) {
    return this.authorized(coachId, id, async (_tx, input) => ({
      ...chartReading(input, chart, message),
      isSynthetic: input.isSynthetic,
      source: input.source,
    }));
  }
  async previousTurn(
    coachId: string,
    id: string,
    requestId: string,
    message: string,
    topic: string,
    chartKey?: string,
  ) {
    return this.withActivity(coachId, id, async (tx, a) => {
      const previous = await tx.assistantTurn.findFirst({
        where: { activityId: id, athleteId: a.athleteId, coachId, requestId },
        select: {
          ...turnFields,
          aiGrant: true,
          revision: true,
          dataHash: true,
        },
      });
      if (
        previous &&
        (previous.aiGrant ||
          previous.message !== message ||
          previous.topic !== topic ||
          (previous.snapshot as { chartKey?: string }).chartKey !== chartKey)
      )
        throw new ConflictException();
      if (!previous) return null;
      const { revision, dataHash, ...saved } = previous;
      return {
        ...saved,
        outdated: revision !== a.revision || dataHash !== a.dataHash,
      };
    });
  }
  async saveTurn(
    coachId: string,
    id: string,
    turn: {
      requestId: string;
      message: string;
      topic: string;
      revision: number;
      dataHash: string;
      provider: string;
      answer: string;
      snapshot: Prisma.InputJsonObject;
      note?: string;
    },
  ) {
    return this.withActivity(coachId, id, async (tx, a) => {
      if (a.revision !== turn.revision || a.dataHash !== turn.dataHash)
        throw new ConflictException(
          'O treino mudou. Reabra a atividade antes de consultar.',
        );
      const scope = { coachId, athleteId: a.athleteId, activityId: id };
      const previous = await tx.assistantTurn.findFirst({
        where: { ...scope, requestId: turn.requestId },
        select: { ...turnFields, aiGrant: true },
      });
      if (previous) {
        if (
          previous.aiGrant ||
          previous.message !== turn.message ||
          previous.topic !== turn.topic ||
          (previous.snapshot as { chartKey?: string }).chartKey !==
            turn.snapshot.chartKey
        )
          throw new ConflictException();
        return previous;
      }
      const saved = await tx.assistantTurn.create({
        data: { ...scope, ...turn },
        select: turnFields,
      });
      await tx.auditLog.create({
        data: {
          coachId,
          resourceId: saved.id,
          action: 'assistant.turn.created',
        },
      });
      return saved;
    });
  }
  async get(coachId: string, id: string, raw: unknown) {
    const parsed = querySchema.safeParse(raw);
    if (!parsed.success)
      throw new BadRequestException('Consulta de análise inválida.');
    const { axis, eventPage, splitPage, splitLimit } = parsed.data;
    return this.authorized(coachId, id, async (tx, input) => {
      const snapshot = await tx.sportsAnalysis.findUnique({
        where: {
          activityId_inputRevision_inputHash_algorithmVersion: {
            activityId: id,
            inputRevision: input.revision,
            inputHash: input.dataHash,
            algorithmVersion: ALGORITHM_VERSION,
          },
        },
      });
      const previous = snapshot
        ? null
        : await tx.sportsAnalysis.findFirst({
            where: { activityId: id },
            select: { id: true },
            orderBy: { createdAt: 'desc' },
          });
      const result =
        snapshot?.status === 'completed'
          ? resultSchema.parse(snapshot.result)
          : null;
      const athlete = await tx.athlete.findUniqueOrThrow({
        where: { id: input.athleteId },
        select: { name: true },
      });
      return {
        activity: {
          id: input.id,
          athleteId: input.athleteId,
          athleteName: athlete.name,
          name: input.name,
          sport: input.sport,
          source: input.source,
          isSynthetic: input.isSynthetic,
          startedAt: input.startedAt,
          revision: input.revision,
          dataHash: input.dataHash,
          distanceMeters: input.distanceMeters,
          durationSeconds: input.durationSeconds,
          durationBasis: input.durationBasis,
          timerSeconds: input.timerSeconds,
          elapsedSeconds: input.elapsedSeconds,
          avgHeartRateBpm: input.avgHeartRateBpm,
          maxHeartRateBpm: input.maxHeartRateBpm,
          avgCadenceRpm: input.avgCadenceRpm,
          totalAscentMeters: input.totalAscentMeters,
        },
        analysis: {
          id: snapshot?.id ?? null,
          status: snapshot?.status ?? 'not_requested',
          obsolete: !snapshot && Boolean(previous),
          version: ALGORITHM_VERSION,
          attempts: snapshot?.attempts ?? 0,
          errorCode: snapshot?.errorCode ?? null,
          finishedAt: snapshot?.finishedAt ?? null,
          result: result
            ? {
                ...result,
                events: result.events.slice(
                  (eventPage - 1) * 50,
                  eventPage * 50,
                ),
                eventCount: result.events.length,
              }
            : null,
        },
        eventPage,
        splitPage,
        series: series(input, axis),
        splits: {
          items: input.splits.slice(
            (splitPage - 1) * splitLimit,
            splitPage * splitLimit,
          ),
          total: input.splits.length,
          page: splitPage,
          limit: splitLimit,
        },
      };
    });
  }
  async request(coachId: string, id: string, body: unknown) {
    if (!z.object({}).strict().safeParse(body).success)
      throw new BadRequestException('Solicitação inválida.');
    if (!this.queue)
      throw new ServiceUnavailableException(
        'Processamento indisponível neste ambiente.',
      );
    return this.authorized(coachId, id, async (tx, input) => {
      await requireEligible(tx, input);
      const analysis = await enqueueAnalysis(
        tx,
        input,
        this.config.GARMIN_QUEUE_NAMESPACE,
        this.queue,
      );
      // Retry explícito somente após falha terminal da mesma versão; snapshot concluído é imutável.
      if (analysis.status === 'failed') {
        const jobId = await this.queue!.sendAnalysis(tx, analysis.id);
        await tx.sportsAnalysis.update({
          where: { id: analysis.id },
          data: {
            status: 'queued',
            attempts: 0,
            errorCode: null,
            finishedAt: null,
            runToken: null,
            leaseUntil: null,
            jobId,
          },
        });
      }
      await tx.auditLog.create({
        data: {
          coachId,
          resourceId: analysis.id,
          action: 'analysis.deterministic.requested',
        },
      });
      return {
        id: analysis.id,
        status: analysis.status === 'failed' ? 'queued' : analysis.status,
      };
    });
  }
  async comparison(coachId: string, id: string, raw: unknown) {
    const parsed = comparisonSchema.safeParse(raw);
    if (!parsed.success)
      throw new BadRequestException(
        'Selecione exatamente dois trechos válidos e a revisão atual.',
      );
    return this.authorized(coachId, id, async (_tx, input) => {
      if (
        input.revision !== parsed.data.inputRevision ||
        input.dataHash !== parsed.data.inputHash
      )
        throw new ConflictException(
          'Atividade atualizada. Atualize a análise antes de comparar.',
        );
      return {
        activityId: id,
        inputRevision: input.revision,
        inputHash: input.dataHash,
        algorithmVersion: ALGORITHM_VERSION,
        ...compare(input, parsed.data.segments),
      };
    });
  }
}
