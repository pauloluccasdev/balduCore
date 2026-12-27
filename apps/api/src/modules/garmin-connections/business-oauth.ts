import { createHash } from 'node:crypto';
import { BadGatewayException, ConflictException } from '@nestjs/common';
import { z } from 'zod';
import type { Config } from '../../config.js';

const registration = 'https://apis.garmin.com/wellness-api/rest/user';
const tokenEndpoint =
  'https://connectapi.garmin.com/di-oauth2-service/oauth/token';
const tokens = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1),
  expires_in: z.number().int().positive(),
  refresh_token_expires_in: z.number().int().positive(),
});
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
  private async send(url: string, init: RequestInit) {
    try {
      const response = await this.request(url, {
        ...init,
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      });
      if (response.ok) return response;
    } catch {
      /* never expose remote credentials or bodies */
    }
    throw new BadGatewayException('Garmin indisponível. Tente novamente.');
  }
  private async token(params: Record<string, string>) {
    const response = await this.send(tokenEndpoint, {
      method: 'POST',
      body: new URLSearchParams({
        ...params,
        client_id: this.config.GARMIN_BUSINESS_CLIENT_ID,
        client_secret: this.config.GARMIN_BUSINESS_CLIENT_SECRET,
      }),
    });
    const data = tokens.parse(await response.json());
    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresAt: Date.now() + 1000 * data.expires_in,
      refreshExpiresAt: Date.now() + 1000 * data.refresh_token_expires_in,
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
    const account = z
      .object({ userId: z.string().min(1) })
      .parse(await (await this.send(registration + '/id', { headers })).json());
    const permissions = await this.permissions(credentials.accessToken);
    if (!permissions.includes('ACTIVITY_EXPORT'))
      throw new ConflictException(
        'Compartilhamento de atividades não autorizado.',
      );
    return { ...credentials, accountId: account.userId, permissions };
  }
  async permissions(accessToken: string) {
    const response = await this.send(registration + '/permissions', {
      headers: { Authorization: 'Bearer ' + accessToken },
    });
    return z.array(z.string()).parse(await response.json());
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
