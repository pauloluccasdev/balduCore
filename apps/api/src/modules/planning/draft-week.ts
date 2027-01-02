import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { z } from 'zod';
import type { Prisma } from '../../generated/prisma/client.js';
import { grantFor, realProvider } from '../consents/ai-consent.js';
import type { Scope } from '../garmin-connections/lifecycle.js';
import type { AnalysisService } from '../sports-analysis/analysis.service.js';
import {
  access,
  context,
  runningTrend,
} from '../sports-analysis/athlete-assistant.js';
import { askOpenAI } from '../sports-analysis/assistant-demo.js';
import { template } from './workout.js';

export const sportSchema = z.enum(['RUNNING', 'CYCLING', 'LAP_SWIMMING']);
export const goalSchema = z.enum([
  'Base aeróbica',
  'Recuperação',
  'Ritmo',
  'Resistência',
]);
const request = z.strictObject({
  start: z.iso.date().refine((d) => new Date(d + 'T12:00Z').getUTCDay() === 1),
  days: z
    .array(z.number().int().min(0).max(6))
    .min(1)
    .max(7)
    .refine((days) => new Set(days).size === days.length),
  sport: sportSchema,
  goal: goalSchema,
  weeklyMinutes: z.number().int().min(1).max(10080).optional(),
  minutes: z.number().int().min(5).max(180),
});
const output = z.strictObject({
  summary: z.string().trim().min(1).max(500),
  sessions: z
    .array(
      z.strictObject({
        day: z.number().int().min(0).max(6),
        name: z.string().trim().min(1).max(100),
        steps: z
          .array(
            z.strictObject({
              intensity: z.enum(['WARMUP', 'ACTIVE', 'RECOVERY', 'COOLDOWN']),
              minutes: z.number().int().min(1).max(180),
            }),
          )
          .min(1)
          .max(10),
      }),
    )
    .max(7),
});
const structured = {
  instructions:
    'Você auxilia um treinador esportivo. Em português, proponha um rascunho semanal conservador, sem publicar nada. Os dias são índices de 0 (segunda) a 6 (domingo). Use somente os dias disponíveis, no máximo uma sessão por dia. Pode deixar dias livres para descanso. Respeite o teto de minutos por sessão somando todas as etapas. Quando houver weeklyMinutes, use como meta máxima da semana, sem obrigação de atingir o total. Na piscina limite cada etapa a 59 minutos. Use um nome descritivo e etapas por tempo. Em summary explique a sugestão e as limitações dos registros. Se faltarem dados essenciais, devolva sessions vazio e explique. Use apenas os indicadores fornecidos como fatos. Não invente métricas, sensações, causas ou diagnósticos. Não prescreva tratamento. Não alegue que consultou a agenda.',
  format: {
    type: 'json_schema',
    name: 'semana',
    strict: true,
    schema: z.toJSONSchema(output, { target: 'draft-7' }),
  },
};
const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' });
function plannedDate(start: string, index: number) {
  const date = new Date(start + 'T12:00Z');
  date.setUTCDate(date.getUTCDate() + index);
  return date.toISOString().slice(0, 10);
}

export function parseDraft(text: string, options: z.infer<typeof request>) {
  try {
    const data = output.parse(JSON.parse(text));
    let budget = options.weeklyMinutes ?? Infinity;
    const remaining = new Set(options.days);
    const sessions = data.sessions
      .sort((a, b) => a.day - b.day)
      .map((item) => {
        const total = item.steps.reduce((n, s) => n + s.minutes, 0);
        budget -= total;
        if (
          budget < 0 ||
          !remaining.delete(item.day) ||
          total > options.minutes
        )
          throw new Error();
        const { name, sport, steps } = template.parse({
          name: item.name,
          sport: options.sport,
          steps: item.steps,
        });
        return {
          date: plannedDate(options.start, item.day),
          name,
          details: { sport, steps, series: [] },
        };
      });
    return { summary: data.summary, sessions };
  } catch {
    throw new ServiceUnavailableException(
      'A sugestão não respeitou os limites do planejamento. Nenhum treino foi criado.',
    );
  }
}

export async function draftWeek(
  service: AnalysisService,
  scope: Scope,
  body: unknown,
  limit: () => Promise<void>,
  env = process.env,
  send = fetch,
) {
  const result = request.safeParse(body);
  const now = new Date();
  if (
    !result.success ||
    result.data.days.some(
      (index) => plannedDate(result.data.start, index) < day.format(now),
    )
  )
    throw new BadRequestException(
      'Revise a modalidade, os dias disponíveis a partir de hoje e o tempo por treino.',
    );
  const provider = realProvider(env);
  if (!provider)
    throw new ServiceUnavailableException(
      'A conexão com a OpenAI está desativada.',
    );
  const { goal, days, sport, minutes, weeklyMinutes } = result.data;
  async function prepare(tx: Prisma.TransactionClient) {
    const generation = await access(tx, scope, service.config.GARMIN_TOKEN_KEY);
    const grant = await grantFor(tx, scope);
    if (!grant)
      throw new ForbiddenException(
        'O aluno precisa autorizar a análise com OpenAI pelo convite de acompanhamento.',
      );
    const ctx = await context(tx, scope, now);
    if (ctx.synthetic || !ctx.sessions.length)
      throw new BadRequestException(
        'O planejamento com IA precisa de atividades reais do aluno.',
      );
    const evidence = [
      ...ctx.comparison,
      'Até cinco sessões recentes, da mais recente à mais antiga.',
      ...ctx.sessions,
    ];
    if (sport === 'RUNNING')
      evidence.push(...(await runningTrend(tx, scope, false, now)));
    const sleep =
      generation === null
        ? []
        : await tx.wellnessSummary.groupBy({
            by: ['day'],
            where: {
              ...scope,
              generation,
              day: { gte: ctx.since, lte: day.format(now) },
              sleepSeconds: { not: null },
            },
            _max: { sleepSeconds: true },
          });
    evidence.push(
      sleep.length
        ? 'Sono médio em ' +
            sleep.length +
            ' de 7 dias: ' +
            Math.round(
              sleep.reduce((sum, d) => sum + (d._max.sleepSeconds ?? 0), 0) /
                sleep.length /
                60,
            ) +
            ' min.'
        : 'Sem dados de sono disponíveis.',
    );
    return { generation, grant, evidence };
  }
  const prepared = await service.db.$transaction(prepare);
  await limit();
  const reply = await askOpenAI(
    JSON.stringify({ goal, days, sport, minutes, weeklyMinutes }),
    prepared.evidence,
    provider,
    send,
    false,
    undefined,
    undefined,
    structured,
  );
  const draft = parseDraft(reply.answer, result.data);
  return service.db.$transaction(async (tx) => {
    const current = await prepare(tx);
    if (JSON.stringify(current) !== JSON.stringify(prepared))
      throw new ConflictException(
        'Os dados ou a autorização mudaram. Gere outra sugestão.',
      );
    await tx.auditLog.create({
      data: {
        coachId: scope.coachId,
        resourceId: scope.athleteId,
        action: 'planning.draft_generated',
      },
    });
    return { ...draft, evidence: prepared.evidence };
  });
}
