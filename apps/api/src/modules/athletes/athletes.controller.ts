import {
  ApiBody,
  ApiCookieAuth,
  ApiHeader,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import {
  Delete,
  HttpCode,
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from '../auth/auth.service.js';
import { AthletesService } from './athletes.service.js';
@ApiTags('Alunos')
@ApiCookieAuth('coachSession')
@Controller('athletes')
export class AthletesController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(AthletesService) private readonly athletes: AthletesService,
  ) {}
  @Get()
  @ApiQuery({
    name: 'q',
    required: false,
    type: String,
    description: 'Nome/e-mail, máximo 120 caracteres',
  })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: ['pending', 'active', 'ended'],
  })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    description: 'Padrão 20, máximo 100',
  })
  async list(@Req() request: Request, @Query() query: unknown) {
    const principal = await this.auth.authenticate(request);
    return {
      ...(await this.athletes.list(principal.coachId, query)),
      isSynthetic: this.auth.config.AUTH_MODE === 'demo',
    };
  }
  @Get(':id')
  async get(@Req() request: Request, @Param('id') id: string) {
    const principal = await this.auth.authenticate(request);
    return {
      ...(await this.athletes.get(principal.coachId, id)),
      isSynthetic: this.auth.config.AUTH_MODE === 'demo',
    };
  }
  @Post()
  @ApiHeader({
    name: 'X-CSRF-Token',
    required: true,
    description: 'Obtido pela sessão; Origin precisa corresponder à APP_ORIGIN',
  })
  @ApiBody({
    schema: {
      type: 'object',
      additionalProperties: false,
      required: ['name', 'email'],
      properties: {
        name: { type: 'string', minLength: 3, maxLength: 120 },
        email: { type: 'string', format: 'email', maxLength: 254 },
      },
    },
  })
  async create(@Req() request: Request, @Body() body: unknown) {
    const principal = await this.auth.authenticate(request);
    this.auth.verifyMutation(request, principal);
    await this.auth.rateLimit(request, `write:${principal.coachId}`, 60);
    return {
      ...(await this.athletes.create(principal.coachId, body)),
      isSynthetic: this.auth.config.AUTH_MODE === 'demo',
    };
  }
  @Delete(':id')
  @HttpCode(204)
  async remove(@Req() request: Request, @Param('id') id: string) {
    const principal = await this.auth.authenticate(request);
    this.auth.verifyMutation(request, principal);
    await this.auth.rateLimit(request, `write:${principal.coachId}`, 60);
    await this.athletes.remove(principal.coachId, id);
  }
  @Patch(':id')
  @ApiHeader({ name: 'X-CSRF-Token', required: true })
  @ApiBody({
    schema: {
      type: 'object',
      additionalProperties: false,
      required: ['name', 'email', 'version'],
      properties: {
        name: { type: 'string', minLength: 3, maxLength: 120 },
        email: { type: 'string', format: 'email', maxLength: 254 },
        version: { type: 'integer', minimum: 1 },
      },
    },
  })
  async update(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const principal = await this.auth.authenticate(request);
    this.auth.verifyMutation(request, principal);
    await this.auth.rateLimit(request, `write:${principal.coachId}`, 60);
    return {
      ...(await this.athletes.update(principal.coachId, id, body)),
      isSynthetic: this.auth.config.AUTH_MODE === 'demo',
    };
  }
}
