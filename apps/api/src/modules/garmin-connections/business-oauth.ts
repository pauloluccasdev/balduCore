import { createHash } from 'node:crypto';
import { BadGatewayException, ConflictException } from '@nestjs/common';
import { z } from 'zod';
import type { Config } from '../../config.js';

const registration = 'https://apis.garmin.com/wellness-api/rest/user';
const tokenEndpoint =
  'https://connectapi.garmin.com/di-oauth2-service/oauth/token';
const seconds = z
  .union([z.number(), z.string().regex(/^\d+$/).transform(Number)])
  .pipe(z.number().int().positive());
const tokens = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1),
  expires_in: seconds,
  refresh_token_expires_in: seconds.nullish(),
});
export class GarminExchangeError extends BadGatewayException {
  constructor(
    readonly stage: string,
    readonly upstreamStatus?: number,
  ) {
    super('Não foi possível concluir a autorização na Garmin.');
  }
}
async function parseResponse<T>(
  response: Response,
  schema: z.ZodType<T>,
  stage: string,
): Promise<T> {
  const result = schema.safeParse(await response.json().catch(() => null));
  if (!result.success)
    throw new GarminExchangeError(stage + '_invalid_response', response.status);
  return result.data;
}
export class GarminBusinessOAuth {
  constructor(
    private config: Config,
    private request: typeof fetch = fetch,
  ) {}
  get redirectUri() {
    return this.config.APP_ORIGIN + '/integracoes/garmin/oauth/callback';
  }
  authorize(state: string, verifier: string) {
    const url = new URL('https://connect.garmin.com/oauth2Confirm');
    url.search = new URLSearchParams({
      response_type: 'code',
      client_id: this.config.GARMIN_BUSINESS_CLIENT_ID,
      redirect_uri: this.redirectUri,
      state,
      code_challenge_method: 'S256',
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    }).toString();
    return url.toString();
  }
  private async send(url: string, init: RequestInit, stage = 'registration') {
    try {
      const response = await this.request(url, {
        ...init,
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      });
      if (response.ok) return response;
      throw new GarminExchangeError(stage, response.status);
    } catch (error) {
      if (error instanceof GarminExchangeError) throw error;
    }
    throw new GarminExchangeError(stage);
  }
  private async token(params: Record<string, string>) {
    const response = await this.send(
      tokenEndpoint,
      {
        method: 'POST',
        body: new URLSearchParams({
          ...params,
          client_id: this.config.GARMIN_BUSINESS_CLIENT_ID,
          client_secret: this.config.GARMIN_BUSINESS_CLIENT_SECRET,
        }),
      },
      'token',
    );
    const data = await parseResponse(response, tokens, 'token');
    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresAt: Date.now() + 1000 * data.expires_in,
      ...(data.refresh_token_expires_in
        ? {
            refreshExpiresAt: Date.now() + 1000 * data.refresh_token_expires_in,
          }
        : {}),
    };
  }
  refresh(refreshToken: string) {
    return this.token({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    });
  }
  async exchange(code: string, verifier: string) {
    const credentials = await this.token({
      grant_type: 'authorization_code',
      code,
      code_verifier: verifier,
      redirect_uri: this.redirectUri,
    });
    const headers = { Authorization: 'Bearer ' + credentials.accessToken };
    const account = await parseResponse(
      await this.send(registration + '/id', { headers }, 'account'),
      z.object({ userId: z.string().min(1) }),
      'account',
    );
    const permissions = await this.permissions(credentials.accessToken);
    if (!permissions.includes('ACTIVITY_EXPORT'))
      throw new ConflictException(
        'Compartilhamento de atividades não autorizado.',
      );
    return { ...credentials, accountId: account.userId, permissions };
  }
  async permissions(accessToken: string) {
    const response = await this.send(
      registration + '/permissions',
      {
        headers: { Authorization: 'Bearer ' + accessToken },
      },
      'permissions',
    );
    const list = z.array(z.string());
    const permissions = z.union([
      list,
      z.object({ permissions: list }).transform((value) => value.permissions),
    ]);
    return parseResponse(response, permissions, 'permissions');
  }
  async revoke(credentials: {
    accessToken: string;
    expiresAt: number;
    refreshToken: string;
  }) {
    const active =
      credentials.expiresAt <= Date.now() + 30000
        ? await this.token({
            grant_type: 'refresh_token',
            refresh_token: credentials.refreshToken,
          })
        : credentials;
    await this.send(registration + '/registration', {
      method: 'DELETE',
      headers: { Authorization: 'Bearer ' + active.accessToken },
    });
  }
}
