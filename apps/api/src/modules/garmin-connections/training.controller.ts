import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  HttpCode,
  NotFoundException,
  ForbiddenException,
  Get,
  Query,
  BadGatewayException,
  Inject,
  Param,
  Post,
  Put,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { AuthService } from '../auth/auth.service.js';
import { decrypt, encrypt } from '../auth/security.js';
import { GarminService } from './garmin.service.js';
import { GarminBusinessOAuth } from './business-oauth.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { eligible, lockRelationship, type Scope } from './lifecycle.js';

function paceSeconds(value: string) {
  const [minutes, seconds] = value.split(':').map(Number);
  return minutes * 60 + seconds;
}
const pace = z
  .string()
  .regex(/^\d{1,2}:[0-5]\d$/)
  .refine((s) => paceSeconds(s) > 0);
export const prescription = z
  .object({
    id: z.uuid(),
    name: z.string().trim().min(1).max(100),
    date: z.iso.date(),
    sport: z.enum(['RUNNING', 'CYCLING', 'LAP_SWIMMING']),
    poolLength: z.number().positive().optional(),
    runSteps: z
      .array(
        z
          .object({
            meters: z.number().int().positive(),
            label: z.string().trim().min(1).max(100).optional(),
            phase: z
              .enum(['Aquecer', 'Moderado', 'Recuperar', 'Desaquecer'])
              .optional(),
            fast: pace,
            slow: pace,
            zone: z.string().max(50).optional(),
          })
          .refine((s) => paceSeconds(s.fast) <= paceSeconds(s.slow)),
      )
      .min(1)
      .max(100)
      .optional(),
    series: z
      .array(
        z.object({
          label: z.string().trim().max(100).optional(),
          reps: z.number().int().min(1).max(100),
          meters: z.number().int().positive(),
          rest: z.number().int().min(0).max(3600),
        }),
      )
      .min(1)
      .max(100)
      .optional(),
    steps: z
      .array(
        z.object({
          intensity: z.enum(['WARMUP', 'ACTIVE', 'RECOVERY', 'COOLDOWN']),
          minutes: z.number().int().min(1).max(600),
        }),
      )
      .max(100),
  })
  .refine(
    (plan) => plan.poolLength === undefined || plan.sport === 'LAP_SWIMMING',
  )
  .refine((plan) =>
    plan.runSteps
      ? plan.sport === 'RUNNING' && !plan.series && !plan.steps.length
      : plan.series
        ? plan.sport === 'LAP_SWIMMING' &&
          plan.steps.length === 0 &&
          plan.series.reduce((sum, r) => sum + r.reps * (r.rest ? 2 : 1), 0) -
            (plan.series.at(-1)?.rest ? 1 : 0) <=
            100
        : plan.steps.length > 0,
  )
  .refine(
    (plan) =>
      plan.sport !== 'LAP_SWIMMING' ||
      plan.steps.every((step) => step.minutes <= 59),
    { message: 'Cada etapa de natação deve ter até 59 minutos.' },
  );
export function workoutBody(plan: z.infer<typeof prescription>) {
  const swimming = plan.sport === 'LAP_SWIMMING';
  const steps: {
    type: string;
    stepOrder: number;
    intensity: string;
    durationType: string;
    durationValue: number;
    targetType: string | null;
    durationValueType?: string;
    targetValueLow?: number;
    targetValueHigh?: number;
  }[] = plan.steps.map((step, i) => ({
    type: 'WorkoutStep',
    stepOrder: i + 1,
    intensity:
      swimming && step.intensity === 'ACTIVE' ? 'MAIN' : step.intensity,
    durationType: 'TIME',
    durationValue: step.minutes * 60,
    targetType: swimming ? null : 'OPEN',
  }));
  for (const step of plan.runSteps ?? [])
    steps.push({
      type: 'WorkoutStep',
      stepOrder: steps.length + 1,
      intensity: step.phase
        ? {
            Aquecer: 'WARMUP',
            Moderado: 'ACTIVE',
            Recuperar: 'RECOVERY',
            Desaquecer: 'COOLDOWN',
          }[step.phase]
        : 'ACTIVE',
      durationType: 'DISTANCE',
      durationValue: step.meters,
      durationValueType: 'METER',
      targetType: 'PACE',
      targetValueLow: 1000 / paceSeconds(step.slow),
      targetValueHigh: 1000 / paceSeconds(step.fast),
    });
  if (plan.series) {
    for (const [index, row] of plan.series.entries()) {
      for (let rep = 0; rep < row.reps; rep++) {
        steps.push({
          type: 'WorkoutStep',
          stepOrder: steps.length + 1,
          intensity: 'MAIN',
          durationType: 'DISTANCE',
          durationValue: row.meters,
          durationValueType: 'METER',
          targetType: null,
        });
        if (row.rest && (index < plan.series.length - 1 || rep < row.reps - 1))
          steps.push({
            type: 'WorkoutStep',
            stepOrder: steps.length + 1,
            intensity: 'REST',
            durationType: 'FIXED_REST',
            durationValue: row.rest,
            targetType: null,
          });
      }
    }
  }
  return {
    ...(swimming
      ? {
          poolLength: plan.poolLength ?? null,
          poolLengthUnit: plan.poolLength ? 'METER' : null,
          description: (plan.series
            ? plan.series
                .map(
                  (r) =>
                    (r.label ? r.label + ' · ' : '') +
                    r.reps +
                    ' × ' +
                    r.meters +
                    ' m · descanso ' +
                    r.rest +
                    ' s',
                )
                .join('\n') +
              '\nDescanso entre repetições, exceto após a última do treino.'
            : plan.steps
                .map(
                  (s) =>
                    ({
                      ACTIVE: 'Parte principal',
                      WARMUP: 'Aquecimento',
                      COOLDOWN: 'Volta à calma',
                      RECOVERY: 'Recuperação',
                    })[s.intensity] +
                    ' · ' +
                    s.minutes +
                    ' min',
                )
                .join('\n')
          ).slice(0, 1024),
        }
      : {}),
    workoutName: plan.name,
    workoutProvider: 'BalduCore',
    workoutSourceId: 'BalduCore',
    sport: plan.sport,
    segments: [
      {
        segmentOrder: 1,
        sport: plan.sport,
        steps,
      },
    ],
  };
}
@Controller('athletes/:athleteId/garmin/training')
export class TrainingController {
  constructor(
    @Inject(AuthService) private auth: AuthService,
    @Inject(GarminService) private service: GarminService,
  ) {}
  private async trainingAccess(tx: Prisma.TransactionClient, scope: Scope) {
    const { config } = this.service;
    await lockRelationship(tx, scope);
    if (!(await eligible(tx, scope))) throw new ForbiddenException();
    const conn = await tx.garminConnection.findUnique({
      where: { coachId_athleteId: scope },
    });
    if (
      conn?.provider !== 'garmin_business' ||
      conn.status !== 'connected' ||
      !conn.encryptedCredentials
    )
      throw new ForbiddenException();
    let credentials = JSON.parse(
      decrypt(conn.encryptedCredentials, config.GARMIN_TOKEN_KEY),
    );
    if (!credentials.permissions?.includes('WORKOUT_IMPORT'))
      throw new ForbiddenException();
    if (credentials.expiresAt < Date.now() + 30000) {
      credentials = {
        ...credentials,
        ...(await new GarminBusinessOAuth(config).refresh(
          credentials.refreshToken,
        )),
      };
      await tx.garminConnection.update({
        where: { id: conn.id },
        data: {
          encryptedCredentials: encrypt(
            JSON.stringify(credentials),
            config.GARMIN_TOKEN_KEY,
          ),
          tokenExpiresAt: new Date(credentials.expiresAt),
          credentialVersion: { increment: 1 },
        },
      });
    }
    return {
      token: credentials.accessToken as string,
      generation: conn.generation,
    };
  }
  @Delete('schedule/:scheduleId')
  @HttpCode(204)
  async removeSchedule(
    @Req() req: Request,
    @Param('athleteId') athleteId: string,
    @Param('scheduleId') scheduleId: string,
    @Query('date') date: string,
  ) {
    return this.changeSchedule(req, athleteId, scheduleId, date);
  }
  @Put('schedule/:scheduleId')
  @HttpCode(204)
  async moveSchedule(
    @Req() req: Request,
    @Param('athleteId') athleteId: string,
    @Param('scheduleId') scheduleId: string,
    @Query('date') date: string,
    @Body() body: unknown,
  ) {
    const target = z.object({ date: z.iso.date() }).safeParse(body);
    if (!target.success)
      throw new BadRequestException('Data de destino inválida.');
    return this.changeSchedule(
      req,
      athleteId,
      scheduleId,
      date,
      target.data.date,
    );
  }
  private async changeSchedule(
    req: Request,
    athleteId: string,
    scheduleId: string,
    date: string,
    target?: string,
  ) {
    const user = await this.auth.authenticate(req);
    this.auth.verifyMutation(req, user);
    if (!/^[1-9]\d*$/.test(scheduleId) || !z.iso.date().safeParse(date).success)
      throw new BadRequestException('Agendamento inválido.');
    const scope = { coachId: user.coachId, athleteId };
    await this.service.db.$transaction(
      async (tx) => {
        const access = await this.trainingAccess(tx, scope);
        const url =
          'https://apis.garmin.com/training-api/schedule/' + scheduleId;
        const request = (method: 'GET' | 'DELETE' | 'PUT', body?: string) =>
          fetch(url, {
            method,
            headers: {
              Authorization: 'Bearer ' + access.token,
              ...(body && { 'Content-Type': 'application/json' }),
            },
            body,
            redirect: 'error',
            cache: 'no-store',
            signal: AbortSignal.timeout(8000),
          });
        const remote = await request('GET');
        if (remote.status === 404) {
          if (target)
            throw new NotFoundException(
              'Agendamento não encontrado na Garmin.',
            );
          return;
        }
        if (!remote.ok)
          throw new BadGatewayException(
            'Não foi possível verificar o agendamento na Garmin.',
          );
        const entry = z
          .object({
            scheduleId: z.number().int(),
            workoutId: z.number().int(),
            date: z.iso.date(),
          })
          .parse(await remote.json());
        if (
          String(entry.scheduleId) !== scheduleId ||
          (entry.date !== date && entry.date !== target)
        )
          throw new ConflictException(
            'O agendamento mudou. Consulte a agenda novamente.',
          );
        const publication = await tx.trainingPublication.findFirst({
          where: {
            ...scope,
            generation: access.generation,
            workoutId: String(entry.workoutId),
          },
          select: { id: true },
        });
        if (!publication)
          throw new NotFoundException('Treino do treinador não encontrado.');
        if (target === entry.date) return;
        const result = target
          ? await request('PUT', JSON.stringify({ ...entry, date: target }))
          : await request('DELETE');
        if (!result.ok && (target || result.status !== 404))
          throw new BadGatewayException(
            target
              ? 'Não foi possível alterar a data na Garmin.'
              : 'Não foi possível remover o treino da agenda Garmin.',
          );
        await tx.auditLog.create({
          data: {
            coachId: scope.coachId,
            resourceId: publication.id,
            action: target
              ? 'garmin.schedule.rescheduled'
              : 'garmin.schedule.removed',
          },
        });
      },
      { timeout: 35000 },
    );
  }
  @Get('week')
  async week(
    @Req() req: Request,
    @Param('athleteId') athleteId: string,
    @Query('start') start: string,
  ) {
    const user = await this.auth.authenticate(req);
    if (!z.iso.date().safeParse(start).success)
      throw new BadRequestException('Data inválida.');
    const endDate = new Date(start + 'T12:00:00Z');
    endDate.setUTCDate(endDate.getUTCDate() + 6);
    const end = endDate.toISOString().slice(0, 10);
    const scope = { coachId: user.coachId, athleteId };
    const { db } = this.service;
    const access = await db.$transaction(
      (tx) => this.trainingAccess(tx, scope),
      { timeout: 15000 },
    );
    const response = await fetch(
      'https://apis.garmin.com/training-api/schedule?' +
        new URLSearchParams({ startDate: start, endDate: end }),
      {
        headers: { Authorization: 'Bearer ' + access.token },
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!response.ok)
      throw new BadGatewayException(
        'Não foi possível consultar a agenda Garmin.',
      );
    const schedule = z
      .array(
        z.object({
          scheduleId: z.number().int(),
          workoutId: z.number().int(),
          date: z.iso.date(),
        }),
      )
      .parse(response.status === 204 ? [] : await response.json());
    const plans = await db.trainingPublication.findMany({
      where: {
        ...scope,
        generation: access.generation,
        workoutId: { in: schedule.map((item) => String(item.workoutId)) },
      },
      select: { workoutId: true, prescription: true },
    });
    const byWorkout = new Map(
      plans.map((row) => [row.workoutId, row.prescription]),
    );
    return schedule
      .filter((item) => item.date >= start && item.date <= end)
      .map((item) => {
        const stored = byWorkout.get(String(item.workoutId));
        const parsed = prescription.safeParse(stored);
        const title = z.object({ name: z.string() }).safeParse(stored);
        return {
          id: String(item.scheduleId),
          date: item.date,
          canRemove: byWorkout.has(String(item.workoutId)),
          name: title.data?.name ?? 'Treino Garmin',
          details: parsed.success
            ? {
                sport: parsed.data.sport,
                poolLength: parsed.data.poolLength,
                steps: parsed.data.steps,
                runSteps: parsed.data.runSteps,
                series: parsed.data.series ?? [],
              }
            : null,
        };
      });
  }
  @Post() async publish(
    @Req() req: Request,
    @Param('athleteId') athleteId: string,
    @Body() body: unknown,
  ) {
    const user = await this.auth.authenticate(req);
    this.auth.verifyMutation(req, user);
    const parsed = prescription.safeParse(body);
    if (!parsed.success)
      throw new BadRequestException('Revise as etapas, a data e a modalidade.');
    const plan = parsed.data,
      scope = { athleteId, coachId: user.coachId };
    const { db, config } = this.service;
    for (const phase of ['workout', 'schedule'] as const) {
      const claimed = await db.$transaction(
        async (tx) => {
          await lockRelationship(tx, scope);
          if (!(await eligible(tx, scope))) throw new ForbiddenException();
          const conn = await tx.garminConnection.findUniqueOrThrow({
            where: { coachId_athleteId: scope },
          });
          if (
            conn.provider !== 'garmin_business' ||
            conn.status !== 'connected' ||
            !conn.encryptedCredentials
          )
            throw new ForbiddenException();
          let credentials = JSON.parse(
            decrypt(conn.encryptedCredentials, config.GARMIN_TOKEN_KEY),
          );
          if (!credentials.permissions?.includes('WORKOUT_IMPORT'))
            throw new ForbiddenException(
              'O aluno precisa autorizar o envio de treinos na Garmin.',
            );
          const saved = await tx.trainingPublication.upsert({
            where: { id: plan.id },
            create: {
              ...scope,
              id: plan.id,
              generation: conn.generation,
              prescription: plan,
              status: 'draft',
            },
            update: {},
          });
          if (
            saved.coachId !== scope.coachId ||
            saved.athleteId !== athleteId ||
            saved.generation !== conn.generation ||
            JSON.stringify(prescription.parse(saved.prescription)) !==
              JSON.stringify(plan)
          )
            throw new ConflictException(
              'A solicitação corresponde a outro treino.',
            );
          if (
            saved.status === 'published' ||
            (phase === 'workout' && saved.status === 'created')
          )
            return null;
          if (saved.status !== (phase === 'workout' ? 'draft' : 'created'))
            throw new ConflictException(
              'O envio já foi iniciado. Confira o calendário antes de repetir.',
            );
          if (credentials.expiresAt < Date.now() + 30000) {
            credentials = {
              ...credentials,
              ...(await new GarminBusinessOAuth(config).refresh(
                credentials.refreshToken,
              )),
            };
            await tx.garminConnection.update({
              where: { id: conn.id },
              data: {
                encryptedCredentials: encrypt(
                  JSON.stringify(credentials),
                  config.GARMIN_TOKEN_KEY,
                ),
                tokenExpiresAt: new Date(credentials.expiresAt),
              },
            });
          }
          await tx.trainingPublication.update({
            where: { id: plan.id },
            data: { status: phase + '_pending' },
          });
          return {
            token: credentials.accessToken as string,
            workoutId: saved.workoutId,
          };
        },
        { timeout: 15000 },
      );
      if (!claimed) continue;
      const isWorkout = phase === 'workout';
      const endpoint = isWorkout
        ? 'https://apis.garmin.com/workoutportal/workout/v2'
        : 'https://apis.garmin.com/training-api/schedule/';
      let response: Response;
      try {
        response = await fetch(endpoint, {
          method: 'POST',
          headers: {
            Authorization: 'Bearer ' + claimed.token,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(
            isWorkout
              ? workoutBody(plan)
              : { workoutId: Number(claimed.workoutId), date: plan.date },
          ),
          redirect: 'error',
          signal: AbortSignal.timeout(8000),
        });
      } catch {
        throw new ConflictException(
          'A Garmin não confirmou o recebimento. Confira o calendário antes de repetir.',
        );
      }
      if (!response.ok) {
        if ([400, 401, 403, 412, 429].includes(response.status))
          await db.trainingPublication.update({
            where: { id: plan.id },
            data: { status: isWorkout ? 'draft' : 'created' },
          });
        throw new ConflictException(
          response.status === 429
            ? 'Limite de envios atingido. Tente mais tarde.'
            : 'A Garmin não confirmou o envio do treino.',
        );
      }
      if (isWorkout) {
        const result = z
          .object({ workoutId: z.number().int().positive() })
          .safeParse(await response.json().catch(() => null));
        if (!result.success)
          throw new ConflictException(
            'A Garmin recebeu o treino sem retornar seu identificador. Confira o calendário.',
          );
        await db.trainingPublication.update({
          where: { id: plan.id },
          data: { status: 'created', workoutId: String(result.data.workoutId) },
        });
      } else
        await db.trainingPublication.update({
          where: { id: plan.id },
          data: { status: 'published' },
        });
    }
    return { status: 'published', date: plan.date };
  }
}
