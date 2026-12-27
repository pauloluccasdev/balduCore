import { z } from 'zod';
import {
  FIT_LIMITS,
  activityDataSchema,
  type ActivityData,
} from '../activities/activity-data.js';
import { ProviderFailure } from './provider.js';
export const PERSONAL_HOST = 'https://personal.connectapi.garmin.com';
export interface PersonalCredentials {
  accessToken: string;
  expiresAt: string;
  fingerprint: string;
}
export interface PersonalActivity {
  externalId: string;
  ownerId: string;
  data: ActivityData;
}
const metric = (value: unknown, max: number, min = 0) =>
  typeof value === 'number' &&
  Number.isFinite(value) &&
  value >= min &&
  value <= max
    ? value
    : null;
const id = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const row = z.object({
  activityId: id,
  ownerId: id,
  startTimeGMT: z.string(),
  activityType: z.object({ typeKey: z.string() }).nullish(),
});
export function normalizePersonalActivity(value: unknown): PersonalActivity {
  const parsed = row.safeParse(value);
  if (!parsed.success)
    throw new ProviderFailure('personal_invalid_activity', false);
  const raw = value as Record<string, unknown>;
  const stamp = parsed.data.startTimeGMT;
  if (!/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z?$/.test(stamp))
    throw new ProviderFailure('personal_invalid_timestamp', false);
  const instant = stamp.replace(' ', 'T').replace(/Z$/, '') + 'Z';
  const date = new Date(instant);
  if (
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 19) !== instant.slice(0, 19)
  )
    throw new ProviderFailure('personal_invalid_timestamp', false);
  const type = parsed.data.activityType?.typeKey;
  const running = [
    'running',
    'trail_running',
    'treadmill_running',
    'indoor_running',
    'track_running',
    'virtual_run',
  ];
  const cycling = [
    'cycling',
    'road_biking',
    'road_cycling',
    'indoor_cycling',
    'mountain_biking',
    'virtual_ride',
    'gravel_cycling',
    'e_bike_fitness',
  ];
  const swimming = ['swimming', 'lap_swimming', 'open_water_swimming'];
  const sport =
    type && running.includes(type)
      ? 'running'
      : type && cycling.includes(type)
        ? 'cycling'
        : type && swimming.includes(type)
          ? 'swimming'
          : type === 'walking'
            ? 'walking'
            : 'other';
  // O domínio usa ciclos/min. Corrida: um ciclo bilateral = dois passos; bike: revoluções.
  const steps = metric(raw.averageRunningCadenceInStepsPerMinute, 510);
  const cadence =
    sport === 'running'
      ? steps === null
        ? null
        : steps / 2
      : sport === 'cycling'
        ? metric(raw.averageBikingCadenceInRevPerMinute, 255)
        : null;
  const duration = metric(raw.duration, 604800);
  const data = activityDataSchema.parse({
    ...(typeof raw.activityName === 'string' && raw.activityName.trim()
      ? { name: raw.activityName.trim().slice(0, 256) }
      : {}),
    sport,
    startedAt: date.toISOString(),
    durationSeconds: duration,
    distanceMeters: metric(raw.distance, 2_000_000),
    timerSeconds: null,
    elapsedSeconds: metric(raw.elapsedDuration, 604800),
    durationBasis: 'provided',
    avgHeartRateBpm: metric(raw.averageHR, 255, 1),
    maxHeartRateBpm: metric(raw.maxHR, 255, 1),
    avgCadenceRpm: cadence,
    totalAscentMeters: metric(raw.elevationGain, 100000),
    samples: [],
    splits: [],
    qualityWarnings: sport === 'other' ? ['unknown_sport'] : [],
  });
  return {
    externalId: String(parsed.data.activityId),
    ownerId: String(parsed.data.ownerId),
    data,
  };
}
export class GarminPersonalProvider {
  constructor(private readonly transport: typeof fetch = fetch) {}
  private async request(
    path: string,
    authorization: string,
    method = 'GET',
    limit = 1_048_576,
  ) {
    return (await this.bytes(path, authorization, method, limit)).toString(
      'utf8',
    );
  }
  async original(credentials: PersonalCredentials, externalId: string) {
    if (!/^\d+$/.test(externalId))
      throw new ProviderFailure('personal_invalid_activity', false);
    return this.bytes(
      '/download-service/files/activity/' + externalId,
      'Bearer ' + credentials.accessToken,
      'GET',
      FIT_LIMITS.bytes + 65536,
    );
  }
  private async bytes(
    path: string,
    authorization: string,
    method = 'GET',
    limit = 1_048_576,
  ) {
    try {
      const response = await this.transport(PERSONAL_HOST + path, {
        method,
        headers: { Authorization: authorization, Accept: '*/*' },
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) {
        await response.body?.cancel().catch(() => {});
        if (response.status === 401 || response.status === 403)
          throw new ProviderFailure('personal_authorization_expired', false);
        if (response.status === 429) {
          const header = response.headers.get('retry-after');
          const seconds =
            header && /^\d+$/.test(header)
              ? Number(header)
              : header
                ? Math.ceil((Date.parse(header) - Date.now()) / 1000)
                : 60;
          throw new ProviderFailure(
            'personal_rate_limited',
            true,
            Number.isFinite(seconds) ? Math.max(1, seconds) : 60,
          );
        }
        throw new ProviderFailure(
          'personal_upstream_unavailable',
          response.status >= 500,
        );
      }
      const reader = response.body?.getReader();
      if (!reader)
        throw new ProviderFailure('personal_invalid_response', false);
      const chunks: Uint8Array[] = [];
      let size = 0;
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > limit) {
            await reader.cancel();
            throw new ProviderFailure('personal_response_too_large', false);
          }
          chunks.push(value);
        }
      } finally {
        reader.releaseLock();
      }
      return Buffer.concat(chunks);
    } catch (error) {
      if (error instanceof ProviderFailure) throw error;
      throw new ProviderFailure('personal_network_unavailable', true);
    }
  }
  async authorize(
    key: string,
    fingerprint: string,
  ): Promise<PersonalCredentials> {
    const token = (
      await this.request(
        '/personalapitoken-service/personal-api/personal-api-key/token',
        `ApiKey ${key}`,
        'POST',
        16_000,
      )
    ).trim();
    if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token))
      throw new ProviderFailure('personal_invalid_token', false);
    let expires: number;
    try {
      const claims = JSON.parse(
        Buffer.from(token.split('.')[1], 'base64url').toString('utf8'),
      );
      expires = claims.exp * 1000;
    } catch {
      throw new ProviderFailure('personal_invalid_token', false);
    }
    // exp é somente prazo de cache; não serve como identidade ou prova de autorização.
    if (!Number.isFinite(expires) || expires <= Date.now())
      throw new ProviderFailure('personal_authorization_expired', false);
    return {
      accessToken: token,
      expiresAt: new Date(
        Math.min(expires, Date.now() + 86_400_000),
      ).toISOString(),
      fingerprint,
    };
  }
  async validate(credentials: PersonalCredentials) {
    const text = await this.request(
      '/userprofile-service/userprofile/settings',
      `Bearer ${credentials.accessToken}`,
      'GET',
      262_144,
    );
    try {
      const data = JSON.parse(text);
      if (!data || typeof data !== 'object' || Array.isArray(data))
        throw new Error();
    } catch {
      throw new ProviderFailure('personal_invalid_response', false);
    }
  }
  async activities(
    credentials: PersonalCredentials,
  ): Promise<PersonalActivity[]> {
    const text = await this.request(
      '/activitylist-service/activities/search/activities?start=0&limit=20&sortOrder=desc&sortBy=startLocal&excludeChildren=true',
      `Bearer ${credentials.accessToken}`,
    );
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      throw new ProviderFailure('personal_invalid_response', false);
    }
    if (!Array.isArray(data) || data.length > 20)
      throw new ProviderFailure('personal_invalid_response', false);
    const activities = data.map(normalizePersonalActivity);
    if (
      new Set(activities.map((a) => a.externalId)).size !== activities.length ||
      new Set(activities.map((a) => a.ownerId)).size > 1
    )
      throw new ProviderFailure('personal_ambiguous_account', false);
    return activities;
  }
}
