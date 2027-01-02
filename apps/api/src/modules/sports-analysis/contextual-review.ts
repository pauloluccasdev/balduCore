import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { digest } from '../auth/security.js';
import { z } from 'zod';
import type { Prisma } from '../../generated/prisma/client.js';
import { allowsNotes, grantFor, realProvider } from '../consents/ai-consent.js';
import { prescription } from '../garmin-connections/training.controller.js';
import { access, context, runningTrend } from './athlete-assistant.js';
import { askOpenAI } from './assistant-demo.js';
import { chartReading, chartSchema } from './chart-reading.js';
import type { AnalysisService } from './analysis.service.js';

const query = z
  .object({
    contextual: z.literal(true),
    requestId: z.uuid(),
    message: z.string().trim().min(1).max(500),
    topic: z.enum(['summary', 'pace', 'effort', 'recovery']).optional(),
    chart: chartSchema.optional(),
  })
  .strict();
const date = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Sao_Paulo',
});
const fields = {
  id: true,
  message: true,
  answer: true,
  provider: true,
  createdAt: true,
} as const;
const orderBy = [{ createdAt: 'desc' as const }, { id: 'desc' as const }];
const metrics = {
  sport: true,
  distanceMeters: true,
  durationSeconds: true,
  timerSeconds: true,
  durationBasis: true,
  avgHeartRateBpm: true,
  avgCadenceRpm: true,
  totalAscentMeters: true,
};
function activePace(meters: number | null, seconds: number | null) {
  if (!meters || !seconds || meters < 0 || seconds < 0) return '';
  const pace = Math.round((1000 * seconds) / meters);
  return (
    ' · ritmo ativo ' +
    Math.floor(pace / 60) +
    ':' +
    String(pace % 60).padStart(2, '0') +
    ' min/km'
  );
}
function redact(text: string, names: string[]) {
  let clean = text.replace(
    /\S+@\S+|https?:\/\/\S+|\b[\da-f]{8}-[\da-f-]{27}\b|(?:\+?\d[\s().-]*){9,}/gi,
    '[omitido]',
  );
  for (const name of names
    .flatMap((n) => n.split(/\s+/))
    .filter((n) => n.length >= 3))
    clean = clean.replace(
      new RegExp(
        '(?<![\\p{L}])' +
          name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') +
          '(?![\\p{L}])',
        'giu',
      ),
      '[pessoa]',
    );
  return clean;
}

export async function contextualReview(
  service: AnalysisService,
  coachId: string,
  target: { activityId: string } | { athleteId: string },
  body: unknown,
  limit: () => Promise<void>,
  env = process.env,
  send = fetch,
) {
  const parsed = query.safeParse(body);
  if (!parsed.success || ('athleteId' in target && parsed.data.chart))
    throw new BadRequestException('Pergunta inválida.');
  const { message, requestId, chart, topic = 'summary' } = parsed.data;
  const provider = realProvider(env);
  if (!provider)
    throw new ServiceUnavailableException(
      'A conexão com a OpenAI está desativada.',
    );
  const activityId = 'activityId' in target ? target.activityId : undefined;
  const now = new Date();
  const key = chart ? JSON.stringify(chart) : undefined;
  async function prepare(tx: Prisma.TransactionClient) {
    const athleteId =
      'athleteId' in target
        ? target.athleteId
        : (
            await tx.activity.findFirst({
              where: { coachId, id: activityId },
              select: { athleteId: true },
            })
          )?.athleteId;
    if (!athleteId) throw new NotFoundException();
    const scope = { coachId, athleteId };
    const generation = await access(tx, scope, service.config.GARMIN_TOKEN_KEY);
    const aiGrant = await grantFor(tx, scope);
    if (!aiGrant)
      throw new ForbiddenException(
        'O aluno precisa autorizar a análise com OpenAI no link recebido por e-mail.',
      );
    const previous = activityId
      ? await tx.assistantTurn.findFirst({
          where: { ...scope, activityId, requestId },
          select: {
            ...fields,
            aiGrant: true,
            healthGeneration: true,
            snapshot: true,
          },
        })
      : await tx.athleteTurn.findFirst({
          where: { ...scope, requestId },
          select: {
            ...fields,
            aiGrant: true,
            healthGeneration: true,
            evidence: true,
          },
        });
    if (previous) {
      if (
        previous.aiGrant !== aiGrant ||
        previous.message !== message ||
        (previous.healthGeneration !== null &&
          previous.healthGeneration !== generation) ||
        ('snapshot' in previous &&
          (previous.snapshot as { chartKey?: string }).chartKey !== key)
      )
        throw new ConflictException();
      const { id, answer, provider, createdAt } = previous;
      return {
        previous: {
          id,
          answer,
          message,
          provider,
          createdAt,
          ...('snapshot' in previous
            ? { snapshot: previous.snapshot }
            : { evidence: previous.evidence }),
        },
      };
    }
    const athlete = await tx.athlete.findUniqueOrThrow({
      where: { coachId_id: { coachId, id: athleteId } },
      select: { name: true, coach: { select: { name: true } } },
    });
    const clean = (v: string) => redact(v, [athlete.name, athlete.coach.name]);
    const workout = activityId
      ? await tx.activity.findFirst({
          where: { ...scope, id: activityId, isSynthetic: false },
          select: {
            _count: { select: { splits: true } },
            ...metrics,
            startedAt: true,
            revision: true,
            dataHash: true,
            splits: {
              orderBy: { ordinal: 'asc' },
              take: 20,
              select: {
                ordinal: true,
                distanceMeters: true,
                timerSeconds: true,
                avgHeartRateBpm: true,
                avgCadenceRpm: true,
              },
            },
          },
        })
      : null;
    if (activityId && !workout) throw new NotFoundException();
    const anchor = workout?.startedAt ?? now;
    const ctx = await context(tx, scope, anchor);
    if (ctx.synthetic)
      throw new ForbiddenException(
        'O contexto real não inclui treinos de teste.',
      );
    const evidence: string[] = [];
    let chartLabel: string | undefined;
    if (chart && activityId) {
      const input = await tx.activity.findFirstOrThrow({
        where: { ...scope, id: activityId, isSynthetic: false },
        include: {
          samples: { orderBy: { ordinal: 'asc' } },
          splits: { orderBy: { ordinal: 'asc' } },
        },
      });
      const reading = chartReading(input, chart, message);
      chartLabel = reading.label;
      evidence.push(...reading.evidence);
    }
    if (workout) {
      const w = workout;
      evidence.push(
        'Sessão selecionada · ' +
          ({
            running: 'Corrida',
            walking: 'Caminhada',
            cycling: 'Ciclismo',
            swimming: 'Natação',
          }[w.sport] ?? 'Outra modalidade') +
          ' · ' +
          (w.distanceMeters ?? '—') +
          ' m · ' +
          (w.durationSeconds ?? '—') +
          ' s ' +
          (w.durationBasis === 'timer'
            ? 'ativos'
            : w.durationBasis === 'elapsed'
              ? 'decorridos'
              : 'informados') +
          activePace(w.distanceMeters, w.timerSeconds) +
          ' · FC média ' +
          (w.avgHeartRateBpm ?? '—') +
          ' bpm · cadência ' +
          (w.avgCadenceRpm ?? '—') +
          ' ciclos/min · subida ' +
          (w.totalAscentMeters ?? '—') +
          ' m.',
      );
      if (!chart)
        evidence.push(
          w.splits.length + ' de ' + w._count.splits + ' voltas incluídas.',
        );
      if (!chart)
        for (const lap of w.splits)
          evidence.push(
            'Volta ' +
              (lap.ordinal + 1) +
              ' · ' +
              (lap.distanceMeters ?? '—') +
              ' m · ' +
              (lap.timerSeconds ?? '—') +
              ' s ativos ' +
              activePace(lap.distanceMeters, lap.timerSeconds) +
              ' · FC ' +
              (lap.avgHeartRateBpm ?? '—') +
              ' bpm · cadência ' +
              (lap.avgCadenceRpm ?? '—') +
              ' ciclos/min.',
          );
    }
    const broad =
      !chart ||
      /histórico|historico|carga|compara|semana|recuper|fadiga|cansa|por que|sono|estresse|planeja|meta/i.test(
        message,
      );
    if (broad) {
      evidence.push(
        'Períodos até ' + (workout ? 'a sessão selecionada' : 'hoje') + '.',
        ...ctx.comparison,
        'Até cinco sessões, da mais recente à mais antiga.',
        ...ctx.sessions,
      );
      if (/30 dias|ritmo|pace|tendência/i.test(message))
        evidence.push(...(await runningTrend(tx, scope, false, anchor)));
    }
    const notes = allowsNotes(aiGrant)
      ? await tx.coachNote.findMany({
          where: {
            ...scope,
            aiGrant,
            OR: [{ activityId: null }, ...(activityId ? [{ activityId }] : [])],
          },
          orderBy,
          take: 3,
          select: { id: true, text: true, activityId: true, createdAt: true },
        })
      : [];
    const noteContext = notes.length
      ? digest(JSON.stringify(notes.map((n) => n.id)))
      : null;
    const recent = {
      noteContext,
      ...scope,
      aiGrant,
      OR: [{ healthGeneration: null }, { healthGeneration: generation }],
    };
    const historyOptions = {
      orderBy,
      take: 3,
      select: { message: true, answer: true, healthGeneration: true },
    };
    const turns =
      activityId && workout
        ? await tx.assistantTurn.findMany({
            ...historyOptions,
            where: {
              ...recent,
              activityId,
              revision: workout.revision,
              dataHash: workout.dataHash,
            },
          })
        : await tx.athleteTurn.findMany({ ...historyOptions, where: recent });
    const history = turns.reverse().map((t) => ({
      message: clean(t.message),
      answer: clean(t.answer).slice(0, 700),
    }));
    let healthGeneration = turns.some((t) => t.healthGeneration !== null)
      ? generation
      : null;
    if (
      /sono|dorm|passos|recuper|estresse|fadiga|cansa|carga|por que|porque|rendeu|pior|queda|difícil/i.test(
        message,
      )
    ) {
      const sleep =
        generation === null
          ? []
          : await tx.wellnessSummary.findMany({
              where: {
                ...scope,
                generation,
                day: { gte: ctx.since, lte: date.format(anchor) },
              },
              orderBy: [{ day: 'desc' }, { kind: 'asc' }],
              take: 14,
            });
      for (const row of sleep) {
        const days = Math.round(
          (Date.parse(date.format(anchor)) - Date.parse(row.day)) / 86400000,
        );
        const values = [
          row.sleepSeconds === null
            ? null
            : Math.round(row.sleepSeconds / 60) + ' min de sono',
          row.steps === null ? null : row.steps + ' passos',
        ].filter(Boolean);
        if (values.length) {
          healthGeneration = generation;
          evidence.push(
            'Dia de referência − ' + days + ' · ' + values.join(' · '),
          );
        }
      }
      evidence.push(
        'Estresse indisponível. Sem registro de sono ou passos nos dias não listados.',
      );
    }
    if (
      (workout && broad) ||
      /agenda|plan|previst|prescri|meta/i.test(message)
    ) {
      const conn = await tx.garminConnection.findFirst({
        where: { ...scope, status: 'connected', provider: 'garmin_business' },
        select: { generation: true },
      });
      const plans = conn
        ? await tx.trainingPublication.findMany({
            where: {
              ...scope,
              generation: conn.generation,
              status: 'published',
              prescription: { path: ['date'], equals: date.format(anchor) },
            },
            orderBy: { id: 'asc' },
            select: { prescription: true },
            take: 5,
          })
        : [];
      let found = false;
      for (const row of plans) {
        const p = prescription.safeParse(row.prescription);
        if (!p.success) continue;
        const plan = p.data;
        const meters =
          plan.runSteps?.reduce((n, s) => n + s.meters, 0) ??
          plan.series?.reduce((n, s) => n + s.reps * s.meters, 0);
        const minutes = plan.steps.reduce((n, s) => n + s.minutes, 0);
        evidence.push(
          'Publicação do dia, sem confirmação de execução · ' +
            plan.sport +
            ' · ' +
            (meters ? meters + ' m' : minutes + ' min'),
        );
        found = true;
      }
      if (!found)
        evidence.push(
          'Sem publicação de treino identificada no dia de referência.',
        );
    }
    return {
      notes: notes.map((n) => ({
        scope: n.activityId ? 'treino' : 'aluno',
        day: date.format(n.createdAt),
        text: clean(n.text),
      })),
      noteContext,
      scope,
      aiGrant,
      healthGeneration,
      history,
      question: clean(message),
      evidence,
      chartLabel,
      revision: workout?.revision,
      dataHash: workout?.dataHash,
    };
  }
  await limit();
  const prepared = await service.db.$transaction(prepare);
  if (prepared.previous) return prepared.previous;
  const reply = await askOpenAI(
    prepared.question,
    prepared.evidence,
    provider,
    send,
    false,
    prepared.history,
    prepared.notes,
  );
  return service.db.$transaction(async (tx) => {
    const current = await prepare(tx);
    if (current.previous) return current.previous;
    if (JSON.stringify(current) !== JSON.stringify(prepared))
      throw new ConflictException('Os dados mudaram. Faça uma nova consulta.');
    const {
      scope,
      aiGrant,
      healthGeneration,
      evidence,
      chartLabel,
      revision,
      dataHash,
    } = current;
    const data = {
      noteContext: current.noteContext,
      ...scope,
      aiGrant,
      healthGeneration,
      requestId,
      message,
      answer: reply.answer,
      provider: reply.provider,
    };
    const saved =
      activityId && revision !== undefined && dataHash
        ? await tx.assistantTurn.create({
            data: {
              ...data,
              activityId,
              topic,
              revision,
              dataHash,
              snapshot: {
                chartKey: key,
                chartLabel: chartLabel ?? 'Treino',
                chartEvidence: evidence,
                synthetic: false,
              },
            },
            select: { ...fields, snapshot: true },
          })
        : await tx.athleteTurn.create({
            data: { ...data, evidence },
            select: { ...fields, evidence: true },
          });
    await tx.auditLog.create({
      data: {
        coachId,
        resourceId: saved.id,
        action: 'assistant.openai.answered',
      },
    });
    return saved;
  });
}
