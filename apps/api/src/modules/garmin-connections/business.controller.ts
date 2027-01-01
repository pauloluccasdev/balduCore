import {
  Body,
  Controller,
  ForbiddenException,
  Inject,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { AuthService } from '../auth/auth.service.js';
import { cookie, readCookie } from '../auth/security.js';
import { input } from '../athletes/athletes.service.js';
import { BusinessRegistration } from './business-registration.js';
const cookieName = 'balducore_garmin_business';
@Controller('public/garmin-business')
export class BusinessController {
  constructor(
    @Inject(AuthService) private auth: AuthService,
    @Inject(BusinessRegistration) private registration: BusinessRegistration,
  ) {}
  private get secure() {
    return this.auth.config.APP_ORIGIN.startsWith('https://');
  }
  private async protect(req: Request) {
    if (req.headers.origin !== this.auth.config.APP_ORIGIN)
      throw new ForbiddenException();
    await this.auth.rateLimit(req, 'business-oauth', 30);
  }
  @Post('start')
  async start(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body() body: unknown,
  ) {
    await this.protect(req);
    const { token } = input(
      z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) }).strict(),
      body,
    );
    const { url, browser } = await this.registration.start(token);
    res.setHeader('Set-Cookie', cookie(cookieName, browser, 600, this.secure));
    return { url };
  }
  @Post('finish')
  async finish(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body() body: unknown,
  ) {
    await this.protect(req);
    const { state, code } = input(
      z
        .object({
          state: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
          code: z.string().min(1).max(2048),
        })
        .strict(),
      body,
    );
    await this.registration.finish(
      state,
      code,
      readCookie(req, cookieName, this.secure),
    );
    res.setHeader('Set-Cookie', cookie(cookieName, '', 0, this.secure));
    return { connected: true };
  }
}
