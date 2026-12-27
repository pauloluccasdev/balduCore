import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Inject,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { AuthService } from '../auth/auth.service.js';
import { decrypt, encrypt } from '../auth/security.js';
import { GarminService } from './garmin.service.js';
import { GarminBusinessOAuth } from './business-oauth.js';
import { eligible, lockRelationship } from './lifecycle.js';

export const prescription = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(100),
  date: z.iso.date(),
  sport: z.enum(['RUNNING', 'CYCLING']),
  steps: z
    .array(
      z.object({
        intensity: z.enum(['WARMUP', 'ACTIVE', 'RECOVERY', 'COOLDOWN']),
        minutes: z.number().int().min(1).max(600),
      }),
    )
    .min(1)
    .max(100),
});
export function workoutBody(plan: z.infer<typeof prescription>) {
  return {
    workoutName: plan.name,
    workoutProvider: 'BalduCore',
    workoutSourceId: 'BalduCore',
    sport: plan.sport,
    segments: [
      {
        segmentOrder: 1,
        sport: plan.sport,
        steps: plan.steps.map((step, i) => ({
          type: 'WorkoutStep',
          stepOrder: i + 1,
          intensity: step.intensity,
          durationType: 'TIME',
          durationValue: step.minutes * 60,
          targetType: 'OPEN',
        })),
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
