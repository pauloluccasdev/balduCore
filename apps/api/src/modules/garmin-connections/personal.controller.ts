import {
  Body,
  Controller,
  Get,
  Post,
  Param,
  ParseUUIDPipe,
  Req,
  Inject,
  NotFoundException,
  HttpCode,
} from '@nestjs/common';
import { ApiCookieAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { AuthService } from '../auth/auth.service.js';
import { GarminService } from './garmin.service.js';
@ApiTags('Garmin Personal — titular local')
@ApiCookieAuth('coachSession')
@Controller('garmin/personal')
export class GarminPersonalController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(GarminService) private readonly garmin: GarminService,
  ) {}
  private service() {
    if (!this.garmin.personal) throw new NotFoundException();
    return this.garmin.personal;
  }
  private async principal(request: Request) {
    const principal = await this.auth.authenticate(request);
    this.auth.verifyMutation(request, principal);
    await this.auth.rateLimit(request, `personal:${principal.coachId}`, 10);
    return principal;
  }
  @Get() async status(@Req() request: Request) {
    return this.service().status(
      (await this.auth.authenticate(request)).coachId,
    );
  }
  @Post('connect')
  @HttpCode(200)
  @ApiHeader({ name: 'X-CSRF-Token', required: true })
  async connect(@Req() request: Request, @Body() body: unknown) {
    return this.service().connect(
      (await this.principal(request)).coachId,
      body,
    );
  }
  @Post('sync')
  @HttpCode(202)
  @ApiHeader({ name: 'X-CSRF-Token', required: true })
  async sync(@Req() request: Request) {
    return this.service().sync((await this.principal(request)).coachId);
  }
  @Post('activities/:id/original')
  @HttpCode(204)
  @ApiHeader({ name: 'X-CSRF-Token', required: true })
  async original(
    @Req() request: Request,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    await this.service().loadOriginal(
      (await this.principal(request)).coachId,
      id,
    );
  }
  @Post('disconnect')
  @HttpCode(200)
  @ApiHeader({ name: 'X-CSRF-Token', required: true })
  async disconnect(@Req() request: Request) {
    return this.service().disconnect((await this.principal(request)).coachId);
  }
}
