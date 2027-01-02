import { grantFor, realProvider } from '../consents/ai-consent.js';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { z } from 'zod';
import type { Prisma } from '../../generated/prisma/client.js';
import {
  eligible,
  lockRelationship,
  type Scope,
} from '../garmin-connections/lifecycle.js';
import { healthPermission } from '../garmin-connections/wellness.js';
import type { AnalysisService } from './analysis.service.js';
import { askOpenAI } from './assistant-demo.js';

const fields = {
  id: true,
  createdAt: true,
  message: true,
  answer: true,
  provider: true,
  evidence: true,
} as const;
const request = z
  .object({
    message: z.string().trim().min(1).max(500),
    requestId: z.uuid(),
    openAI: z.boolean(),
  })
  .strict();
const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' });
const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const sports: Record<string, string> = {
  running: 'Corrida',
  walking: 'Caminhada',
  cycling: 'Ciclismo',
  swimming: 'Natação',
};
const basis = (value: string) =>
  value === 'timer'
    ? 'tempo ativo'
    : value === 'elapsed'
      ? 'tempo decorrido'
      : 'duração informada';
const volume = (distance: number | null, seconds: number | null) =>
  [
    distance === null ? null : number.format(distance / 1000) + ' km',
    seconds === null ? null : number.format(seconds / 60) + ' min',
  ]
    .filter(Boolean)
    .join(' · ') || 'Sem distância ou duração';

export async function access(
  tx: Prisma.TransactionClient,
  scope: Scope,
  key: string,
) {
  if (!z.uuid().safeParse(scope.athleteId).success)
    throw new NotFoundException();
  await lockRelationship(tx, scope);
  if (!(await eligible(tx, scope))) throw new NotFoundException();
  const conn = await tx.garminConnection.findUnique({
    where: { coachId_athleteId: scope },
    select: {
      provider: true,
      status: true,
      generation: true,
      encryptedCredentials: true,
    },
  });
  return conn?.provider === 'garmin_business' &&
    conn.status === 'connected' &&
    conn.encryptedCredentials &&
    healthPermission(conn.encryptedCredentials, key)
    ? conn.generation
    : null;
}

export async function context(
  tx: Prisma.TransactionClient,
  scope: Scope,
  now: Date,
  runningOnly = false,
) {
  const start = (daysAgo: number) =>
    new Date(
      day.format(new Date(now.getTime() - daysAgo * 86400000)) +
        'T00:00:00-03:00',
    );
  const since = start(6);
  const where = { ...scope, startedAt: { lte: now } };
  // Não misturar atividades de demonstração com o histórico real.
  const real = await tx.activity.findFirst({
    where: { ...where, isSynthetic: false },
    select: { id: true },
  });
  const filter = { ...where, isSynthetic: !real };
  const aggregate = (from: Date, to: Date) =>
    tx.activity.groupBy({
      by: ['sport', 'durationBasis'],
      orderBy: [{ sport: 'asc' }, { durationBasis: 'asc' }],
      where: { ...filter, startedAt: { gte: from, lt: to } },
      _sum: { distanceMeters: true, durationSeconds: true },
      _count: { _all: true, distanceMeters: true, durationSeconds: true },
    });
  const week = await aggregate(since, new Date(now.getTime() + 1));
  const previous = await aggregate(start(13), since);
  const recent = await tx.activity.findMany({
    where: runningOnly ? { ...filter, sport: 'running' } : filter,
    orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
    take: 5,
    select: {
      sport: true,
      startedAt: true,
      distanceMeters: true,
      durationSeconds: true,
      durationBasis: true,
      avgHeartRateBpm: true,
      timerSeconds: true,
    },
  });
  const blocked =
    real ||
    (await tx.activity.findFirst({
      where: { ...filter, source: { notIn: ['manual_fit', 'garmin_mock'] } },
      select: { id: true },
    }));
  const describe = (period: (typeof week)[number]) => {
    const n = period._count._all;
    if (!n) return 'Nenhum treino registrado';
    const partial =
      period._count.distanceMeters < n || period._count.durationSeconds < n;
    return (
      n +
      (n === 1 ? ' treino' : ' treinos') +
      ' · ' +
      volume(period._sum.distanceMeters, period._sum.durationSeconds) +
      (partial ? ' (dados parciais)' : '')
    );
  };
  const total = week.reduce((sum, row) => sum + row._count._all, 0);
  const summary =
    week.length === 1
      ? describe(week[0])
      : !total
        ? 'Nenhum treino registrado'
        : total +
          ' treinos · ' +
          new Set(week.map((row) => row.sport)).size +
          ' modalidade(s)';
  const breakdown = (period: typeof week) =>
    period
      .map(
        (row) =>
          (sports[row.sport] ?? 'Outra modalidade') +
          ' (' +
          basis(row.durationBasis) +
          ') · ' +
          describe(row),
      )
      .join(' / ') || 'Nenhum treino registrado';
  const comparison = [
    'Últimos 7 dias — ' + breakdown(week),
    '7 dias anteriores — ' + breakdown(previous),
  ];
  const sessions = recent.map((a) => {
    const pace =
      a.sport === 'running' && a.timerSeconds && a.distanceMeters
        ? Math.round((a.timerSeconds * 1000) / a.distanceMeters)
        : null;
    return [
      sports[a.sport] ?? 'Outra modalidade',
      volume(a.distanceMeters, a.durationSeconds) +
        ' (' +
        basis(a.durationBasis) +
        ')',
      pace
        ? Math.floor(pace / 60) +
          ':' +
          String(pace % 60).padStart(2, '0') +
          ' /km'
        : null,
      a.avgHeartRateBpm !== null
        ? 'FC média de ' + a.avgHeartRateBpm + ' bpm'
        : null,
    ]
      .filter(Boolean)
      .join(' · ');
  });
  return {
    summary,
    comparison,
    sessions,
    dates: recent.map((a) => day.format(a.startedAt)),
    synthetic: !real && recent.length > 0,
    canAsk: !blocked && recent.length > 0,
    since: day.format(since),
  };
}

// Ritmo ponderado pela distância das corridas com distância e tempo ativo válidos.
export async function runningTrend(
  tx: Prisma.TransactionClient,
  scope: Scope,
  synthetic: boolean,
  now: Date,
) {
  const from = (days: number) =>
    new Date(
      day.format(new Date(now.getTime() - days * 86400000)) + 'T00:00:00-03:00',
    );
  const split = from(14);
  const period = async (label: string, gte: Date, lt: Date) => {
    const totals = await tx.activity.aggregate({
      where: {
        ...scope,
        isSynthetic: synthetic,
        sport: 'running',
        startedAt: { gte, lt },
        timerSeconds: { gt: 0 },
        distanceMeters: { gt: 0 },
      },
      _sum: { timerSeconds: true, distanceMeters: true },
      _count: true,
    });
    const { timerSeconds, distanceMeters } = totals._sum;
    if (!timerSeconds || !distanceMeters)
      return label + ' — Sem corridas com tempo ativo e distância.';
    const pace = Math.round((timerSeconds * 1000) / distanceMeters);
    return (
      label +
      ' — ' +
      Math.floor(pace / 60) +
      ':' +
      String(pace % 60).padStart(2, '0') +
      ' /km em ' +
      totals._count +
      (totals._count === 1 ? ' corrida' : ' corridas')
    );
  };
  return [
    await period('15 dias anteriores', from(29), split),
    await period('Últimos 15 dias', split, new Date(now.getTime() + 1)),
  ];
}

export async function visibleAthleteTurns(
  tx: Prisma.TransactionClient,
  scope: Scope,
  key: string,
) {
  const generation = await access(tx, scope, key);
  return {
    ...scope,
    OR: [{ healthGeneration: null }, { healthGeneration: generation }],
  };
}

export async function athleteChat(
  service: AnalysisService,
  scope: Scope,
  before?: string,
) {
  if (before !== undefined && !z.uuid().safeParse(before).success)
    throw new BadRequestException();
  return service.db.$transaction(async (tx) => {
    const where = await visibleAthleteTurns(
      tx,
      scope,
      service.config.GARMIN_TOKEN_KEY,
    );
    if (
      before &&
      !(await tx.athleteTurn.findFirst({
        where: { ...where, id: before },
        select: { id: true },
      }))
    )
      throw new NotFoundException();
    const rows = await tx.athleteTurn.findMany({
      where,
      select: fields,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 11,
      ...(before ? { cursor: { id: before }, skip: 1 } : {}),
    });
    const ctx = await context(tx, scope, new Date());
    return {
      items: rows.slice(0, 10).reverse(),
      hasMore: rows.length > 10,

      contextual:
        !!realProvider(process.env) &&
        !ctx.synthetic &&
        !!(await grantFor(tx, scope)),
      summary: ctx.summary,
      synthetic: ctx.synthetic,
      canAsk:
        ctx.canAsk &&
        service.config.NODE_ENV === 'development' &&
        process.env.AI_PROVIDER === 'openai',
    };
  });
}

export async function askAthlete(
  service: AnalysisService,
  scope: Scope,
  raw: unknown,
  limit: () => Promise<void>,
  env: NodeJS.ProcessEnv = process.env,
  send: typeof fetch = fetch,
) {
  const parsed = request.safeParse(raw);
  if (!parsed.success) throw new BadRequestException('Pergunta inválida.');
  const { message, requestId, openAI } = parsed.data;
  const text = message
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  const paceTrend =
    /30 dias|trinta dias/.test(text) && /ritmo|pace|corrida/.test(text);
  const recovery = /sono|dorm|recuper|estresse/.test(text);
  const plan = /planej|sugira|proxim|montar|ajust/.test(text);
  const last = /ultim[oa] (treino|atividade|sessao)/.test(text);
  const compare =
    /ritmo|pace|cardiac|frequencia|\bfc\b|desempenho|cinco|5 treinos/.test(
      text,
    );
  const now = new Date();
  const prepare = async (tx: Prisma.TransactionClient) => {
    const generation = await access(tx, scope, service.config.GARMIN_TOKEN_KEY);
    const previous = await tx.athleteTurn.findUnique({
      where: { coachId_athleteId_requestId: { ...scope, requestId } },
      select: { ...fields, healthGeneration: true, aiGrant: true },
    });
    if (previous) {
      if (
        previous.aiGrant ||
        previous.message !== message ||
        (previous.healthGeneration !== null &&
          previous.healthGeneration !== generation)
      )
        throw new ConflictException();
      return { previous };
    }
    const ctx = await context(tx, scope, now, /corrida|ritmo|pace/.test(text));
    if (
      openAI &&
      (!ctx.canAsk ||
        service.config.NODE_ENV !== 'development' ||
        env.AI_PROVIDER !== 'openai')
    )
      throw new ForbiddenException(
        'OpenAI disponível apenas no piloto com treinos de teste.',
      );
    const evidence = paceTrend
      ? await runningTrend(tx, scope, ctx.synthetic, now)
      : last
        ? ctx.sessions.slice(0, 1)
        : compare
          ? ctx.sessions
          : ctx.comparison;
    const dated = evidence.map((line, i) =>
      !paceTrend && (last || compare)
        ? ctx.dates[i].split('-').reverse().join('/') + ' · ' + line
        : line,
    );
    let answer = dated.join('\n');
    let healthGeneration: number | null = null;
    if (recovery) {
      const sleep =
        generation === null || ctx.synthetic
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
      const sleepText = sleep.length
        ? 'Sono médio de ' +
          number.format(
            sleep.reduce((n, d) => n + (d._max.sleepSeconds ?? 0), 0) /
              sleep.length /
              3600,
          ) +
          ' h em ' +
          sleep.length +
          ' noite(s) nos últimos 7 dias.'
        : 'Sem registros de sono disponíveis nos últimos 7 dias.';
      if (sleep.length) healthGeneration = generation;
      dated.push(sleepText);
      answer =
        sleepText +
        ' ' +
        ctx.comparison[0] +
        '. Não há dados de estresse nesta consulta. Confirme o esforço percebido com o aluno.';
    } else if (plan)
      answer =
        ctx.comparison.join('\n') +
        '\nAntes de definir as sessões, confirme o objetivo, os dias disponíveis e a recuperação do aluno. Nenhum treino foi agendado.';
    else if (
      !paceTrend &&
      !last &&
      !compare &&
      !/carga|resum|semana|volume|distancia|duracao|treinos|atividade/.test(
        text,
      )
    )
      throw new BadRequestException(
        'Pergunte sobre volume semanal, últimas sessões, sono ou planejamento.',
      );
    if (!ctx.sessions.length && !recovery && !paceTrend)
      answer = /corrida|ritmo|pace/.test(text)
        ? 'Não há corridas registradas para este aluno.'
        : 'Ainda não há treinos registrados para este aluno.';
    if (ctx.synthetic) {
      answer = 'Dados de teste · ' + answer;
      dated.unshift('Atividades de teste');
    }
    return { answer, evidence: dated, healthGeneration, external: evidence };
  };
  const prepared = await service.db.$transaction(prepare);
  if (prepared.previous) return prepared.previous;
  let provider = 'Leitura local',
    answer = prepared.answer;
  if (openAI) {
    await limit();
    const prompt = paceTrend
      ? 'Compare os ritmos médios dos dois períodos de 15 dias, indicando os limites da comparação.'
      : recovery
        ? 'O que falta para avaliar a recuperação?'
        : plan
          ? 'Sugira um rascunho de organização semanal para revisão pelo treinador, sem definir intensidades ou inventar disponibilidade.'
          : last
            ? 'Resuma a sessão mais recente.'
            : compare
              ? 'Compare as últimas sessões por modalidade, da mais recente para a mais antiga.'
              : 'Compare o volume semanal registrado.';
    const reply = await askOpenAI(prompt, prepared.external, env, send, true);
    provider = reply.provider;
    answer = reply.answer;
  }
  return service.db.$transaction(async (tx) => {
    const current = await prepare(tx);
    if (current.previous) return current.previous;
    if (JSON.stringify(current) !== JSON.stringify(prepared))
      throw new ConflictException('Os dados mudaram. Faça uma nova consulta.');
    const saved = await tx.athleteTurn.create({
      data: {
        ...scope,
        message,
        requestId,
        provider,
        answer,
        evidence: prepared.evidence,
        healthGeneration: prepared.healthGeneration,
      },
      select: fields,
    });
    await tx.auditLog.create({
      data: {
        coachId: scope.coachId,
        resourceId: saved.id,
        action: 'assistant.athlete.created',
      },
    });
    return saved;
  });
}
