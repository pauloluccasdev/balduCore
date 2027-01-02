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
import { template } from './workout.js';

const version = z.coerce.number().int().positive().max(2147483646);
const filters = z.object({
  q: z.string().trim().max(100).default(''),
  sport: z.enum(['RUNNING', 'CYCLING', 'LAP_SWIMMING']).optional(),
  page: z.coerce.number().int().min(1).max(100000).default(1),
});
const outdated = () =>
  new ConflictException(
    'Modelo indisponível ou alterado. Atualize a biblioteca antes de continuar.',
  );

@Controller('workout-templates')
export class TemplatesController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(PrismaClient) private readonly db: PrismaClient,
  ) {}
  @Get()
  async list(@Req() req: Request, @Query() query: unknown) {
    const { coachId } = await this.auth.authenticate(req);
    const result = filters.safeParse(query);
    if (!result.success) throw new BadRequestException('Filtros inválidos.');
    const { q, sport, page } = result.data;
    const where = {
      coachId,
      sport,
      nameKey: { contains: q.toLowerCase().replace(/[\\%_]/g, '\\$&') },
    };
    const [rows, total] = await this.db.$transaction([
      this.db.workoutTemplate.findMany({
        where,
        orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * 5,
        take: 5,
      }),
      this.db.workoutTemplate.count({ where }),
    ]);
    return {
      total,
      items: rows.map(({ id, version, structure, name, sport }) => ({
        id,
        version,
        name,
        details: { series: [], ...(structure as Prisma.JsonObject), sport },
      })),
    };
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
    @Query('version') revision: string,
  ) {
    return this.save(req, body, { id, version: revision });
  }
  private async save(
    req: Request,
    body: unknown,
    edit?: { id: string; version: string },
  ) {
    const user = await this.auth.authenticate(req);
    this.auth.verifyMutation(req, user);
    const { coachId } = user;
    const parsed = template.safeParse(body);
    if (!parsed.success)
      throw new BadRequestException(
        'Revise o nome, a modalidade e as etapas do modelo.',
      );
    const { name, sport, ...structure } = parsed.data;
    const data = { name, sport, structure, nameKey: name.toLowerCase() };
    try {
      return await this.db.$transaction(async (tx) => {
        let id: string;
        if (edit) {
          const target = z.object({ id: z.uuid(), version }).safeParse(edit);
          if (!target.success)
            throw new BadRequestException('Modelo inválido.');
          id = target.data.id;
          const result = await tx.workoutTemplate.updateMany({
            where: { coachId, ...target.data },
            data: { ...data, version: { increment: 1 } },
          });
          if (!result.count) throw outdated();
        } else {
          ({ id } = await tx.workoutTemplate.create({
            data: { coachId, ...data },
          }));
        }
        await tx.auditLog.create({
          data: {
            coachId,
            resourceId: id,
            action: edit
              ? 'workout_template.updated'
              : 'workout_template.created',
          },
        });
        return { id };
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        throw new ConflictException(
          'Já existe um modelo com esse nome. Escolha outro nome ou edite o existente.',
        );
      throw error;
    }
  }
  @Delete(':id')
  @HttpCode(204)
  async remove(
    @Req() req: Request,
    @Param('id') id: string,
    @Query('version') revision: string,
  ) {
    const user = await this.auth.authenticate(req);
    this.auth.verifyMutation(req, user);
    const { coachId } = user;
    const target = z
      .object({ id: z.uuid(), version })
      .safeParse({ id, version: revision });
    if (!target.success) throw new BadRequestException('Modelo inválido.');
    await this.db.$transaction(async (tx) => {
      const result = await tx.workoutTemplate.deleteMany({
        where: { coachId, ...target.data },
      });
      if (!result.count) throw outdated();
      await tx.auditLog.create({
        data: { coachId, resourceId: id, action: 'workout_template.deleted' },
      });
    });
  }
}
