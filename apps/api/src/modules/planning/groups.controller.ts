import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import { AuthService } from '../auth/auth.service.js';

const groupData = z.strictObject({
  name: z.string().trim().min(1).max(80),
  athleteIds: z.array(z.uuid()).min(1).max(200),
});
const target = z.object({
  id: z.uuid(),
  version: z.coerce.number().int().positive().max(2147483646),
});
const conflict = () =>
  new ConflictException(
    'Grupo indisponível ou alterado. Atualize os grupos antes de continuar.',
  );

@Controller('training-groups')
export class GroupsController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(PrismaClient) private readonly db: PrismaClient,
  ) {}
  @Get()
  async list(@Req() req: Request) {
    const { coachId } = await this.auth.authenticate(req);
    return this.db.trainingGroup.findMany({
      where: { coachId },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        version: true,
        members: {
          where: { coachId, relationship: { status: 'active' } },
          select: { athleteId: true },
        },
      },
    });
  }
  @Post()
  create(@Req() req: Request, @Body() body: unknown) {
    return this.save(req, body);
  }
  @Put(':id')
  edit(
    @Req() req: Request,
    @Body() body: unknown,
    @Param('id') id: string,
    @Query('version') version: string,
  ) {
    return this.save(req, body, { id, version });
  }
  private async save(
    req: Request,
    body: unknown,
    edit?: { id: string; version: string },
  ) {
    const user = await this.auth.authenticate(req);
    this.auth.verifyMutation(req, user);
    const { coachId } = user;
    const parsed = groupData.safeParse(body);
    if (!parsed.success)
      throw new BadRequestException(
        'Informe o nome e selecione de 1 a 200 alunos ativos.',
      );
    const { name, athleteIds } = parsed.data;
    try {
      return await this.db.$transaction(async (tx) => {
        const active = await tx.coachAthleteRelationship.count({
          where: { coachId, status: 'active', athleteId: { in: athleteIds } },
        });
        if (active !== athleteIds.length)
          throw new BadRequestException('Revise a seleção de alunos ativos.');
        let groupId: string;
        if (edit) {
          const t = target.safeParse(edit);
          if (!t.success) throw new BadRequestException('Grupo inválido.');
          groupId = t.data.id;
          const result = await tx.trainingGroup.updateMany({
            where: { coachId, ...t.data },
            data: { name, version: { increment: 1 } },
          });
          if (!result.count) throw conflict();
          await tx.trainingMember.deleteMany({ where: { coachId, groupId } });
        } else {
          groupId = (await tx.trainingGroup.create({ data: { coachId, name } }))
            .id;
        }
        await tx.trainingMember.createMany({
          data: athleteIds.map((athleteId) => ({
            coachId,
            groupId,
            athleteId,
          })),
        });
        await tx.auditLog.create({
          data: {
            coachId,
            resourceId: groupId,
            action: edit ? 'training_group.updated' : 'training_group.created',
          },
        });
        return { id: groupId };
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        throw new ConflictException('Já existe um grupo com esse nome.');
      throw error;
    }
  }
  @Delete(':id')
  @HttpCode(204)
  async remove(
    @Req() req: Request,
    @Param('id') id: string,
    @Query('version') version: string,
  ) {
    const user = await this.auth.authenticate(req);
    this.auth.verifyMutation(req, user);
    const { coachId } = user;
    const t = target.safeParse({ id, version });
    if (!t.success) throw new BadRequestException('Grupo inválido.');
    await this.db.$transaction(async (tx) => {
      const result = await tx.trainingGroup.deleteMany({
        where: { coachId, ...t.data },
      });
      if (!result.count) throw conflict();
      await tx.auditLog.create({
        data: { coachId, resourceId: id, action: 'training_group.deleted' },
      });
    });
  }
}
