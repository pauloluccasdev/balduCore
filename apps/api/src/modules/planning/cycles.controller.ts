import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { PrismaClient, type Prisma } from '../../generated/prisma/client.js';
import { AuthService } from '../auth/auth.service.js';
import {
  eligible,
  lockRelationship,
  type Scope,
} from '../garmin-connections/lifecycle.js';
import { goalSchema, sportSchema } from './draft-week.js';

const cycle = z.strictObject({
  sport: sportSchema,
  goal: goalSchema,
  start: z.iso
    .date()
    .refine(
      (s) =>
        s >= '2000-01-01' && s < '2100-01-01' && new Date(s).getUTCDay() === 1,
    )
    .transform((s) => new Date(s)),
  targets: z
    .array(z.number().int().min(0).max(10080))
    .min(2)
    .max(52)
    .refine((t) => t.some(Boolean)),
});
const key = z.object({
  id: z.uuid(),
  version: z.coerce.number().int().positive().max(2147483646),
});
const end = (item: { start: Date; targets: number[] }) =>
  item.start.getTime() + item.targets.length * 604800000;
async function check(tx: Prisma.TransactionClient, scope: Scope) {
  await lockRelationship(tx, scope);
  if (!(await eligible(tx, scope)))
    throw new NotFoundException('Aluno indisponível.');
}

@Controller('athletes/:athleteId/planning/cycles')
export class CyclesController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(PrismaClient) private readonly db: PrismaClient,
  ) {}
  @Get()
  async list(@Req() req: Request, @Param('athleteId') athleteId: string) {
    const { coachId } = await this.auth.authenticate(req);
    const scope = { coachId, athleteId };
    return this.db.$transaction(async (tx) => {
      await check(tx, scope);
      const cycles = await tx.trainingCycle.findMany({
        where: scope,
        orderBy: [{ start: 'desc' }, { sport: 'asc' }],
        select: {
          id: true,
          version: true,
          sport: true,
          goal: true,
          start: true,
          targets: true,
        },
      });
      if (!cycles.length) return [];
      // Activity timestamps are stored in UTC without a time zone. Group by local Monday.
      const totals = await tx.$queryRaw<
        {
          id: string;
          offsetDays: number;
          count: number;
          measured: number;
          seconds: number | null;
          bases: string[];
        }[]
      >`
 SELECT c.id, (date_trunc('week',a."startedAt" AT TIME ZONE 'UTC' AT TIME ZONE 'America/Sao_Paulo')::date-c.start) AS "offsetDays",
 count(*)::int AS count, count(a."durationSeconds")::int AS measured, sum(a."durationSeconds") AS seconds,
 array_agg(DISTINCT a."durationBasis") AS bases
 FROM "TrainingCycle" c JOIN "Activity" a USING ("coachId","athleteId")
 WHERE c."coachId"=${coachId} AND c."athleteId"=${athleteId} AND NOT a."isSynthetic"
 AND a.sport=CASE c.sport WHEN 'LAP_SWIMMING' THEN 'swimming' ELSE lower(c.sport) END
 AND a."startedAt">=(c.start::timestamp AT TIME ZONE 'America/Sao_Paulo' AT TIME ZONE 'UTC')
 AND a."startedAt"<((c.start+7*cardinality(c.targets))::timestamp AT TIME ZONE 'America/Sao_Paulo' AT TIME ZONE 'UTC')
 AND a."startedAt" <= (now() AT TIME ZONE 'UTC')
 GROUP BY 1,2`;
      const byWeek = new Map(totals.map((t) => [t.id + '/' + t.offsetDays, t]));
      return cycles.map((c) => ({
        ...c,
        start: c.start.toISOString().slice(0, 10),
        weeks: c.targets.map((_, i) => byWeek.get(c.id + '/' + i * 7) ?? null),
      }));
    });
  }
  @Post()
  create(
    @Req() req: Request,
    @Param('athleteId') a: string,
    @Body() body: unknown,
  ) {
    return this.write(req, a, body);
  }
  @Put(':id')
  edit(
    @Req() req: Request,
    @Param('athleteId') a: string,
    @Param('id') id: string,
    @Query('version') version: string,
    @Body() body: unknown,
  ) {
    return this.write(req, a, body, { id, version });
  }
  @Delete(':id')
  @HttpCode(204)
  async remove(
    @Req() req: Request,
    @Param('athleteId') a: string,
    @Param('id') id: string,
    @Query('version') version: string,
  ) {
    await this.write(req, a, undefined, { id, version }, true);
  }
  private async write(
    req: Request,
    athleteId: string,
    body: unknown,
    ref?: { id: string; version: string },
    remove = false,
  ) {
    const user = await this.auth.authenticate(req);
    this.auth.verifyMutation(req, user);
    const scope = { coachId: user.coachId, athleteId };
    const target = ref ? key.safeParse(ref) : null;
    if (target && !target.success)
      throw new BadRequestException('Ciclo inválido.');
    const current = target?.data;
    return this.db.$transaction(async (tx) => {
      await check(tx, scope);
      let id = current?.id;
      let count = 0;
      if (remove && current) {
        count = (
          await tx.trainingCycle.deleteMany({ where: { ...scope, ...current } })
        ).count;
      } else {
        const parsed = cycle.safeParse(body);
        if (!parsed.success)
          throw new BadRequestException(
            'Revise o início na segunda-feira e as metas de 2 a 52 semanas. Informe ao menos uma meta positiva.',
          );
        const data = parsed.data;
        const peers = await tx.trainingCycle.findMany({
          where: {
            ...scope,
            sport: data.sport,
            start: { lt: new Date(end(data)) },
            ...(current ? { id: { not: current.id } } : {}),
          },
        });
        if (peers.some((p) => end(p) > data.start.getTime()))
          throw new ConflictException(
            'Já existe um ciclo dessa modalidade no período escolhido.',
          );
        if (current)
          count = (
            await tx.trainingCycle.updateMany({
              where: { ...scope, ...current },
              data: { ...data, version: { increment: 1 } },
            })
          ).count;
        else {
          id = (await tx.trainingCycle.create({ data: { ...scope, ...data } }))
            .id;
          count = 1;
        }
      }
      if (!count || !id)
        throw new ConflictException(
          'Este ciclo mudou. Atualize a página antes de continuar.',
        );
      await tx.auditLog.create({
        data: {
          coachId: user.coachId,
          resourceId: id,
          action:
            'planning.cycle_' +
            (remove ? 'deleted' : current ? 'updated' : 'created'),
        },
      });
      return { id };
    });
  }
}
