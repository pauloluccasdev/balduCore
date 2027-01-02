import { draftWeek } from '../planning/draft-week.js';
import { contextualReview } from './contextual-review.js';
import { chartSchema } from './chart-reading.js';
import {
  Module,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  Controller,
  Get,
  Post,
  Param,
  Req,
  Query,
  Body,
  Inject,
  HttpCode,
  type DynamicModule,
} from '@nestjs/common';
import {
  ApiTags,
  ApiCookieAuth,
  ApiHeader,
  ApiBody,
  ApiQuery,
  ApiOperation,
} from '@nestjs/swagger';
import type { Request } from 'express';
import type { PrismaClient } from '../../generated/prisma/client.js';
import type { Config } from '../../config.js';
import type { IdentityProvider } from '../auth/google-provider.js';
import { AuthModule } from '../auth/auth.module.js';
import { AuthService } from '../auth/auth.service.js';
import type { IntegrationQueue } from '../activity-processing/queue.js';
import { z } from 'zod';
import { athleteChat, askAthlete } from './athlete-assistant.js';
import { localReading } from './local-reading.js';
import { randomUUID } from 'node:crypto';
import { askDemo, askOpenAI } from './assistant-demo.js';
import { AnalysisService } from './analysis.service.js';
@ApiTags('Análise esportiva')
@ApiCookieAuth('coachSession')
@Controller('activities/:id/analysis')
class AnalysisController {
  constructor(
    @Inject(AuthService) readonly auth: AuthService,
    @Inject(AnalysisService) readonly analysis: AnalysisService,
  ) {}
  @Get()
  @ApiOperation({
    summary:
      'Consulta consistente da revisão, análise, séries reduzidas e splits; GET não enfileira trabalho',
  })
  @ApiQuery({ name: 'axis', required: false, enum: ['time', 'distance'] })
  @ApiQuery({
    name: 'eventPage',
    required: false,
    type: Number,
    description: 'Até 50 eventos por página',
  })
  @ApiQuery({
    name: 'splitPage',
    required: false,
    type: Number,
    description: 'Até 100 splits por página',
  })
  async get(
    @Req() req: Request,
    @Param('id') id: string,
    @Query() query: unknown,
  ) {
    const user = await this.auth.authenticate(req);
    await this.auth.rateLimit(req, `analysis-read:${user.coachId}`, 120);
    return this.analysis.get(user.coachId, id, query);
  }
  @Post()
  @HttpCode(202)
  @ApiHeader({ name: 'X-CSRF-Token', required: true })
  @ApiBody({ schema: { type: 'object', additionalProperties: false } })
  async request(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const user = await this.auth.authenticate(req);
    this.auth.verifyMutation(req, user);
    await this.auth.rateLimit(req, `analysis-write:${user.coachId}`, 20);
    return this.analysis.request(user.coachId, id, body);
  }
  @Post('assistant-demo')
  @HttpCode(200)
  async demo(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    if (this.auth.config.NODE_ENV !== 'development')
      throw new NotFoundException();
    const user = await this.auth.authenticate(req);
    this.auth.verifyMutation(req, user);
    await this.auth.rateLimit(req, `assistant-demo:${user.coachId}`, 3, true);
    await this.analysis.checkAssistantAccess(user.coachId, id);
    return askDemo(body, process.env);
  }
  @Get('assistant-history')
  async history(
    @Req() req: Request,
    @Param('id') id: string,
    @Query('before') before?: string,
  ) {
    const user = await this.auth.authenticate(req);
    await this.auth.rateLimit(req, `assistant-history:${user.coachId}`, 120);
    return this.analysis.history(user.coachId, id, before);
  }
  @Post('assistant-review')
  @HttpCode(200)
  async review(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const user = await this.auth.authenticate(req);
    this.auth.verifyMutation(req, user);
    if (z.object({ contextual: z.literal(true) }).safeParse(body).success) {
      await this.auth.rateLimit(req, 'assistant-write:' + user.coachId, 60);
      return contextualReview(
        this.analysis,
        user.coachId,
        { activityId: id },
        body,
        () =>
          this.auth.rateLimit(
            req,
            'assistant-openai:' + user.coachId,
            10,
            true,
          ),
      );
    }
    const query = z
      .object({
        topic: z.enum(['summary', 'pace', 'effort', 'recovery']),
        message: z.string().trim().min(1).max(500).optional(),
        requestId: z.uuid().optional(),
        local: z.boolean().default(false),
        chart: chartSchema.optional(),
      })
      .strict()
      .safeParse(body);
    if (!query.success) throw new BadRequestException('Pergunta inválida.');
    const { topic, local, requestId = randomUUID() } = query.data;
    const prompts = {
      summary: 'Resuma o treino',
      effort:
        'Que variação de esforço pode ser observada pelas medidas disponíveis?',
      pace: 'Compare o ritmo das voltas com tempo e distância conhecidos.',
      recovery:
        'Quais informações faltam para investigar recuperação e desempenho?',
    };
    const message = query.data.message ?? prompts[topic];
    const chart = query.data.chart;
    const chartKey = chart ? JSON.stringify(chart) : undefined;
    const external = !local && (!!chart || topic !== 'summary');
    if (external && this.auth.config.NODE_ENV !== 'development')
      throw new NotFoundException();
    await this.auth.rateLimit(req, `assistant-write:${user.coachId}`, 60);
    const previous = await this.analysis.previousTurn(
      user.coachId,
      id,
      requestId,
      message,
      topic,
      chartKey,
    );
    if (previous) return previous;
    if (chart && chartKey) {
      const context = await this.analysis.chartContext(
        user.coachId,
        id,
        chart,
        message,
      );
      let reply = { answer: context.answer, provider: 'Leitura local' };
      if (external) {
        if (
          !context.isSynthetic ||
          !['manual_fit', 'garmin_mock'].includes(context.source)
        )
          throw new ForbiddenException(
            'O piloto externo usa apenas atividades de teste.',
          );
        await this.auth.rateLimit(
          req,
          'assistant-demo:' + user.coachId,
          3,
          true,
        );
        reply = await askOpenAI(
          context.question,
          context.evidence,
          process.env,
        );
      }
      return this.analysis.saveTurn(user.coachId, id, {
        requestId,
        topic,
        message,
        revision: chart.revision,
        dataHash: chart.hash,
        snapshot: {
          chartKey,
          chartLabel: context.label,
          chartEvidence: context.evidence,
          synthetic: context.isSynthetic,
        },
        answer: reply.answer,
        provider: reply.provider,
      });
    }
    const ws = await this.analysis.get(user.coachId, id, {
      splitLimit: external ? 10 : 100,
    });
    const a = ws.activity;
    const snapshot = {
      activity: {
        sport: a.sport,
        startedAt: a.startedAt.toISOString(),
        isSynthetic: a.isSynthetic,
        distanceMeters: a.distanceMeters,
        durationSeconds: a.durationSeconds,
        avgHeartRateBpm: a.avgHeartRateBpm,
        avgCadenceRpm: a.avgCadenceRpm,
      },
      total: ws.splits.total,
      laps:
        external || topic === 'pace' || topic === 'effort'
          ? ws.splits.items.map(
              ({ ordinal, distanceMeters, timerSeconds, avgHeartRateBpm }) => ({
                ordinal,
                distanceMeters,
                timerSeconds,
                avgHeartRateBpm,
              }),
            )
          : [],
    };
    const turn = {
      requestId,
      topic,
      message,
      snapshot,
      revision: a.revision,
      dataHash: a.dataHash,
    };
    if (!external)
      return this.analysis.saveTurn(user.coachId, id, {
        ...turn,
        provider: 'Leitura local',
        ...localReading(ws, topic),
      });
    if (!a.isSynthetic || !['manual_fit', 'garmin_mock'].includes(a.source))
      throw new ForbiddenException(
        'O piloto externo usa apenas atividades de teste.',
      );
    await this.auth.rateLimit(req, `assistant-demo:${user.coachId}`, 3, true);
    const evidence = [
      `Modalidade: ${a.sport}. Distância: ${a.distanceMeters ?? 'indisponível'} m. Duração: ${a.durationSeconds ?? 'indisponível'} s.`,
      `FC média: ${a.avgHeartRateBpm ?? 'indisponível'} bpm. Cadência média: ${a.avgCadenceRpm ?? 'indisponível'} ciclos/min.`,
      `Voltas incluídas: ${ws.splits.items.length} de ${ws.splits.total}. Sem dados de sono, estresse ou percepção de esforço nesta consulta.`,
      ...ws.splits.items.map(
        (s) =>
          `Volta ${s.ordinal + 1}: distância ${s.distanceMeters ?? 'indisponível'} m, tempo ativo ${s.timerSeconds ?? 'indisponível'} s, FC média ${s.avgHeartRateBpm ?? 'indisponível'} bpm.`,
      ),
    ];
    const { answer, provider } = await askOpenAI(
      prompts[topic],
      evidence,
      process.env,
    );
    const saved = await this.analysis.saveTurn(user.coachId, id, {
      ...turn,
      provider,
      answer,
      note: 'Esta consulta não inclui sono, estresse ou percepção de esforço.',
    });
    return { ...saved, evidence };
  }
  @Post('compare')
  @HttpCode(200)
  @ApiHeader({ name: 'X-CSRF-Token', required: true })
  @ApiBody({
    schema: {
      type: 'object',
      additionalProperties: false,
      required: ['inputRevision', 'inputHash', 'segments'],
      properties: {
        inputRevision: { type: 'integer', minimum: 1 },
        inputHash: { type: 'string', pattern: '^[a-f0-9]{64}$' },
        segments: {
          type: 'array',
          minItems: 2,
          maxItems: 2,
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['kind', 'from', 'to'],
            properties: {
              kind: { type: 'string', enum: ['time', 'distance', 'splits'] },
              from: { type: 'number' },
              to: { type: 'number' },
            },
          },
        },
      },
    },
  })
  async compare(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const user = await this.auth.authenticate(req);
    this.auth.verifyMutation(req, user);
    await this.auth.rateLimit(req, `analysis-compare:${user.coachId}`, 60);
    return this.analysis.comparison(user.coachId, id, body);
  }
}
@ApiCookieAuth('coachSession')
@Controller('athletes/:id')
class AthleteHistoryController {
  constructor(
    @Inject(AuthService) readonly auth: AuthService,
    @Inject(AnalysisService) readonly analysis: AnalysisService,
  ) {}
  @Get('assistant')
  async chat(
    @Req() req: Request,
    @Param('id') athleteId: string,
    @Query('before') before?: string,
  ) {
    const { coachId } = await this.auth.authenticate(req);
    await this.auth.rateLimit(req, 'assistant-history:' + coachId, 120);
    return athleteChat(this.analysis, { coachId, athleteId }, before);
  }
  @Post('assistant')
  @HttpCode(200)
  async ask(
    @Req() req: Request,
    @Param('id') athleteId: string,
    @Body() body: unknown,
  ) {
    const user = await this.auth.authenticate(req);
    this.auth.verifyMutation(req, user);
    const { coachId } = user;
    await this.auth.rateLimit(req, 'assistant-write:' + coachId, 60);
    if (z.object({ contextual: z.literal(true) }).safeParse(body).success)
      return contextualReview(this.analysis, coachId, { athleteId }, body, () =>
        this.auth.rateLimit(req, 'assistant-openai:' + coachId, 10, true),
      );
    return askAthlete(this.analysis, { coachId, athleteId }, body, () =>
      this.auth.rateLimit(req, 'assistant-demo:' + coachId, 3, true),
    );
  }
  @Post('planning/draft')
  @HttpCode(200)
  async draft(
    @Req() req: Request,
    @Param('id') athleteId: string,
    @Body() body: unknown,
  ) {
    const user = await this.auth.authenticate(req);
    this.auth.verifyMutation(req, user);
    await this.auth.rateLimit(req, 'assistant-write:' + user.coachId, 60);
    return draftWeek(
      this.analysis,
      { coachId: user.coachId, athleteId },
      body,
      () =>
        this.auth.rateLimit(req, 'assistant-openai:' + user.coachId, 10, true),
    );
  }
  @Get('assistant-history')
  async list(
    @Req() req: Request,
    @Param('id') id: string,
    @Query('page') page: unknown,
  ) {
    const user = await this.auth.authenticate(req);
    await this.auth.rateLimit(req, `assistant-history:${user.coachId}`, 120);
    return this.analysis.athleteHistory(user.coachId, id, page);
  }
}
@Module({})
export class AnalysisModule {
  static register(
    client: PrismaClient,
    config: Config,
    queue?: IntegrationQueue,
    provider?: IdentityProvider,
  ): DynamicModule {
    return {
      module: AnalysisModule,
      imports: [AuthModule.register(client, config, provider)],
      controllers: [AnalysisController, AthleteHistoryController],
      providers: [
        {
          provide: AnalysisService,
          useValue: new AnalysisService(client, config, queue),
        },
      ],
    };
  }
}
