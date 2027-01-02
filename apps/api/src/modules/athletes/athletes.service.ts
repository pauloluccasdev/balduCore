import type { Config } from '../../config.js';
import { decrypt } from '../auth/security.js';
import { GarminBusinessOAuth } from '../garmin-connections/business-oauth.js';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { z } from 'zod';
import type { PrismaClient } from '../../generated/prisma/client.js';
const fields = {
  name: z.string().trim().min(3).max(120),
  email: z
    .string()
    .trim()
    .email()
    .max(254)
    .transform((value) => value.toLowerCase()),
};
const createSchema = z.object(fields).strict();
const updateSchema = z
  .object({ ...fields, version: z.number().int().positive() })
  .strict();
const listSchema = z
  .object({
    q: z.string().trim().max(120).default(''),
    status: z.enum(['pending', 'active', 'ended']).optional(),
    recent: z
      .string()
      .max(110)
      .transform((value) => value.split(','))
      .pipe(z.array(z.uuid()).max(3))
      .optional(),
    page: z.coerce.number().int().min(1).max(10000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(5),
  })
  .strict();
export function input<T>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success)
    throw new BadRequestException(
      'Dados inválidos. Verifique os campos e filtros.',
    );
  return parsed.data;
}
export class AthletesService {
  constructor(
    private readonly db: PrismaClient,
    private readonly config: Config,
  ) {}
  async remove(coachId: string, athleteId: string) {
    const where = { coachId, athleteId };
    await this.db.$transaction(
      async (tx) => {
        const rows = await tx.$queryRaw<
          { id: string }[]
        >`SELECT id FROM "Athlete" WHERE id=${athleteId} AND "coachId"=${coachId} FOR UPDATE`;
        if (!rows.length) throw new NotFoundException('Aluno não encontrado.');
        await tx.$queryRaw`SELECT id FROM "CoachAthleteRelationship" WHERE "coachId"=${coachId} AND "athleteId"=${athleteId} FOR UPDATE`;
        const connection = await tx.garminConnection.findUnique({
          where: { coachId_athleteId: where },
        });
        if (
          connection?.provider === 'garmin_business' &&
          connection.encryptedCredentials
        ) {
          await new GarminBusinessOAuth(this.config).revoke(
            JSON.parse(
              decrypt(
                connection.encryptedCredentials,
                this.config.GARMIN_TOKEN_KEY,
              ),
            ),
          );
        }
        await tx.monitoringEvent.deleteMany({ where });
        await tx.coachFeedbackRevision.deleteMany({ where });
        await tx.coachFeedback.deleteMany({ where });
        await tx.fitImport.deleteMany({ where });
        await tx.activity.deleteMany({ where });
        await tx.trainingPublication.deleteMany({ where });
        await tx.wellnessSummary.deleteMany({ where });
        await tx.integrationEvent.deleteMany({ where });
        await tx.garminAuthorizationAttempt.deleteMany({ where });
        await tx.consentEvidence.deleteMany({ where });
        await tx.withdrawalAccess.deleteMany({ where });
        await tx.enrollmentSession.deleteMany({ where });
        await tx.invitation.deleteMany({ where });
        await tx.personalDataAccess.deleteMany({ where });
        await tx.garminConnection.deleteMany({ where });
        await tx.coachAthleteRelationship.deleteMany({ where });
        await tx.athlete.delete({
          where: { coachId_id: { coachId, id: athleteId } },
        });
        await tx.auditLog.create({
          data: { coachId, resourceId: athleteId, action: 'athlete.deleted' },
        });
      },
      { timeout: 30000 },
    );
  }
  async list(coachId: string, query: unknown) {
    const { q, status, page, limit, recent = [] } = input(listSchema, query);
    const where = {
      coachId,
      ...(status ? { relationship: { is: { status } } } : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' as const } },
              { email: { contains: q, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };
    const include = {
      relationship: {
        include: {
          garminConnection: { select: { status: true, isSynthetic: true } },
        },
      },
    } as const;
    const offset = (page - 1) * limit;
    return this.db.$transaction(async (tx) => {
      const total = await tx.athlete.count({ where });
      // Ordene antes de paginar. Só os recentes ainda visíveis ocupam vagas.
      const first = recent.length
        ? await tx.athlete.findMany({
            where: { ...where, id: { in: recent } },
            include,
          })
        : [];
      first.sort((a, b) => recent.indexOf(a.id) - recent.indexOf(b.id));
      const items = first.slice(offset, offset + limit);
      if (items.length < limit) {
        const remaining = await tx.athlete.findMany({
          where: first.length
            ? { ...where, id: { notIn: first.map((item) => item.id) } }
            : where,
          include,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          skip: Math.max(0, offset - first.length),
          take: limit - items.length,
        });
        items.push(...remaining);
      }
      return { items, total, page, limit };
    });
  }
  async get(coachId: string, id: string) {
    const athlete = await this.db.athlete.findUnique({
      where: { coachId_id: { coachId, id } },
      include: {
        relationship: {
          include: {
            garminConnection: { select: { status: true, isSynthetic: true } },
          },
        },
      },
    });
    if (!athlete) throw new NotFoundException('Aluno não encontrado.');
    return athlete;
  }
  async create(coachId: string, body: unknown) {
    const data = input(createSchema, body);
    try {
      return await this.db.$transaction(async (tx) => {
        const athlete = await tx.athlete.create({
          data: { ...data, coachId, relationship: { create: {} } },
          include: {
            relationship: {
              include: {
                garminConnection: {
                  select: { status: true, isSynthetic: true },
                },
              },
            },
          },
        });
        await tx.auditLog.create({
          data: { coachId, action: 'athlete.created', resourceId: athlete.id },
        });
        return athlete;
      });
    } catch (error) {
      this.conflict(error);
    }
  }
  async update(coachId: string, id: string, body: unknown) {
    const { version, ...data } = input(updateSchema, body);
    try {
      return await this.db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "CoachAthleteRelationship" WHERE "coachId" = ${coachId} AND "athleteId" = ${id} FOR UPDATE`;
        const athlete = await tx.athlete.findUnique({
          where: { coachId_id: { coachId, id } },
        });
        if (!athlete) throw new NotFoundException('Aluno não encontrado.');
        if (data.email !== athlete.email) {
          await tx.invitation.updateMany({
            where: { coachId, athleteId: id, revokedAt: null },
            data: { revokedAt: new Date() },
          });
        }
        const result = await tx.athlete.updateMany({
          where: { coachId, id, version },
          data: { ...data, version: { increment: 1 } },
        });
        if (!result.count)
          throw new ConflictException(
            'Cadastro alterado. Recarregue antes de salvar.',
          );
        await tx.auditLog.create({
          data: { coachId, action: 'athlete.updated', resourceId: id },
        });
        return tx.athlete.findUniqueOrThrow({
          where: { coachId_id: { coachId, id } },
          include: {
            relationship: {
              include: {
                garminConnection: {
                  select: { status: true, isSynthetic: true },
                },
              },
            },
          },
        });
      });
    } catch (error) {
      this.conflict(error);
    }
  }
  private conflict(error: unknown): never {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2002'
    )
      throw new ConflictException(
        'Já existe aluno com esse e-mail neste treinador.',
      );
    throw error;
  }
}
