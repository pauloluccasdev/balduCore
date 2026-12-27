import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  Inject,
  Param,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { decrypt } from '../auth/security.js';
import { AuthService } from '../auth/auth.service.js';
import { GarminService } from './garmin.service.js';
import type {
  IntegrationEvent,
  Prisma,
} from '../../generated/prisma/client.js';
import { eligible, lockRelationship } from './lifecycle.js';

const common = z.object({
  userId: z.string().min(1).max(128),
  summaryId: z.string().min(1).max(128),
  calendarDate: z.iso.date(),
});
export const daily = common.extend({
  steps: z.number().int().nonnegative().nullish(),
});
export const sleep = common.extend({
  durationInSeconds: z.number().int().nonnegative().nullish(),
  overallSleepScore: z
    .object({ value: z.number().int().min(0).max(100).nullish() })
    .nullish(),
});
export function healthPermission(ciphertext: string, key: string) {
  return (
    JSON.parse(decrypt(ciphertext, key)).permissions?.includes(
      'HEALTH_EXPORT',
    ) === true
  );
}
export async function storeWellness(
  tx: Prisma.TransactionClient,
  event: IntegrationEvent,
  raw: unknown,
) {
  const isDaily = event.kind === 'business_daily';
  const dailyData = isDaily ? daily.parse(raw) : null;
  const sleepData = isDaily ? null : sleep.parse(raw);
  const scope = {
    coachId: event.coachId,
    athleteId: event.athleteId,
    generation: event.generation,
    day: (dailyData ?? sleepData)!.calendarDate,
    kind: event.kind,
  };
  const where = { coachId_athleteId_generation_day_kind: scope };
  const existing = await tx.wellnessSummary.findUnique({ where });
  if (existing && existing.receivedAt > event.createdAt) return;
  const values = {
    steps: dailyData?.steps ?? null,
    sleepSeconds: sleepData?.durationInSeconds ?? null,
    sleepScore: sleepData?.overallSleepScore?.value ?? null,
    receivedAt: event.createdAt,
  };
  await tx.wellnessSummary.upsert({
    where,
    create: { ...scope, ...values },
    update: values,
  });
}
@Controller('athletes/:athleteId/garmin/wellness')
export class WellnessController {
  constructor(
    @Inject(AuthService) private auth: AuthService,
    @Inject(GarminService) private service: GarminService,
  ) {}
  @Get() async list(
    @Req() req: Request,
    @Param('athleteId') athleteId: string,
    @Query() raw: unknown,
  ) {
    const user = await this.auth.authenticate(req);
    const q = z
      .object({
        page: z.coerce.number().int().min(1).max(10000).default(1),
        limit: z.coerce
          .number()
          .pipe(
            z.union([
              z.literal(5),
              z.literal(10),
              z.literal(20),
              z.literal(50),
              z.literal(100),
            ]),
          )
          .default(5),
      })
      .safeParse(raw);
    if (!q.success) throw new BadRequestException();
    const scope = { coachId: user.coachId, athleteId };
    return this.service.db.$transaction(async (tx) => {
      await lockRelationship(tx, scope);
      const conn = await tx.garminConnection.findUnique({
        where: { coachId_athleteId: scope },
      });
      if (
        !(await eligible(tx, scope)) ||
        conn?.provider !== 'garmin_business' ||
        conn.status !== 'connected' ||
        !conn.encryptedCredentials ||
        !healthPermission(
          conn.encryptedCredentials,
          this.service.config.GARMIN_TOKEN_KEY,
        )
      )
        throw new ForbiddenException();
      const where = { ...scope, generation: conn.generation };
      const days = await tx.wellnessSummary.groupBy({
        by: ['day'],
        where,
        orderBy: { day: 'desc' },
        skip: (q.data.page - 1) * q.data.limit,
        take: q.data.limit,
        _max: { steps: true, sleepSeconds: true, sleepScore: true },
      });
      const [count] = await tx.$queryRaw<
        { total: number }[]
      >`SELECT count(DISTINCT "day")::int AS total FROM "WellnessSummary" WHERE "coachId"=${scope.coachId} AND "athleteId"=${athleteId} AND "generation"=${conn.generation}`;
      return {
        items: days.map((d) => ({ day: d.day, ...d._max })),
        total: count.total,
        ...q.data,
      };
    });
  }
}
