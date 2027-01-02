import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { z } from 'zod';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { eligible, lockRelationship } from '../garmin-connections/lifecycle.js';
import { grantFor, allowsNotes } from '../consents/ai-consent.js';
import { input } from '../athletes/athletes.service.js';
import { pageSchema } from './contracts.js';

const create = z
  .object({
    id: z.uuid(),
    text: z.string().trim().min(1).max(500),
    activityId: z.uuid().nullable(),
    share: z.boolean(),
  })
  .strict();
const sharing = create.pick({ id: true, share: true });
type Action = 'list' | 'create' | 'sharing';

export async function coachNotes(
  db: PrismaClient,
  coachId: string,
  athleteId: string,
  action: Action,
  raw: unknown,
) {
  if (!z.uuid().safeParse(athleteId).success) throw new NotFoundException();
  const scope = { coachId, athleteId };
  return db.$transaction(async (tx) => {
    await lockRelationship(tx, scope);
    if (!(await eligible(tx, scope))) throw new NotFoundException();
    const grant = await grantFor(tx, scope);
    const authorized = allowsNotes(grant);
    if (action === 'list') {
      const { page, limit } = input(pageSchema, raw);
      const rows = await tx.coachNote.findMany({
        where: scope,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit,
        skip: (page - 1) * limit,
        include: {
          activity: {
            select: { sport: true, startedAt: true, isSynthetic: true },
          },
        },
      });
      return {
        authorized,
        total: await tx.coachNote.count({ where: scope }),
        items: rows.map((n) => ({
          id: n.id,
          text: n.text,
          createdAt: n.createdAt,
          activity: n.activity,
          activityId: n.activityId,
          shared: authorized && grant === n.aiGrant,
        })),
      };
    }
    const data =
      action === 'create'
        ? { kind: 'create' as const, ...input(create, raw) }
        : { kind: 'sharing' as const, ...input(sharing, raw) };
    const { id, share } = data;
    if (share && !authorized)
      throw new ForbiddenException(
        'O aluno precisa autorizar o uso das notas com a OpenAI.',
      );
    const aiGrant = share ? grant : null;
    const note = await tx.coachNote.findFirst({ where: { ...scope, id } });
    if (data.kind === 'create') {
      const { activityId, text } = data;
      if (note) {
        if (
          note.text !== text ||
          note.activityId !== activityId ||
          note.aiGrant !== aiGrant
        )
          throw new ConflictException('Nota já registrada com outros dados.');
        return { id };
      }
      if (activityId) {
        const activity = await tx.activity.findFirst({
          where: { ...scope, id: activityId },
          select: { isSynthetic: true },
        });
        if (!activity) throw new NotFoundException();
        if (share && activity.isSynthetic)
          throw new BadRequestException('Notas de teste ficam privadas.');
      }
      await tx.coachNote.create({
        data: { ...scope, id, text, activityId, aiGrant },
      });
    } else {
      if (!note) throw new NotFoundException();
      if (
        share &&
        note.activityId &&
        !(await tx.activity.findFirst({
          where: { ...scope, id: note.activityId, isSynthetic: false },
        }))
      )
        throw new BadRequestException('Notas de teste ficam privadas.');
      await tx.coachNote.update({ where: { id }, data: { aiGrant } });
    }
    await tx.auditLog.create({
      data: {
        coachId,
        resourceId: id,
        action: 'coach-note.' + action + (share ? '.shared' : '.private'),
      },
    });
    return { id };
  });
}
