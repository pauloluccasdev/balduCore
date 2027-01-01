import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import {
  GarminPersonalProvider,
  normalizePersonalActivity,
  PERSONAL_HOST,
} from './modules/garmin-connections/personal-provider.js';
import { ProviderFailure } from './modules/garmin-connections/provider.js';
import { readConfig } from './config.js';
const key = 'synthetic-personal-key-only-for-unit-tests';
const token = `e30.${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')}.signature`;
const activity = {
  activityId: 123,
  ownerId: 456,
  startTimeGMT: '2026-12-20 11:30:00',
  activityType: { typeKey: 'running' },
  distance: 10000,
  duration: 3600,
  averageHR: 144,
  averageRunningCadenceInStepsPerMinute: 180,
  startLatitude: -20,
  ownerFullName: 'Não deve persistir',
};
test('Personal oficial: token text/plain, host e headers fixos, sem redirects, limites e normalização mínima', async () => {
  const calls: { url: string; headers: Headers }[] = [];
  const provider = new GarminPersonalProvider(async (input, init) => {
    const url = String(input);
    calls.push({ url, headers: new Headers(init?.headers) });
    assert.equal(init?.redirect, 'error');
    assert.equal(init?.cache, 'no-store');
    assert.ok(init?.signal);
    if (url.includes('/token')) return new Response(token);
    if (url.endsWith('/settings'))
      return Response.json({ displayName: 'Test' });
    return Response.json([activity]);
  });
  const credentials = await provider.authorize(key, 'fingerprint');
  await provider.validate(credentials);
  const rows = await provider.activities(credentials);
  assert.equal(calls.length, 3);
  assert.ok(calls.every((c) => c.url.startsWith(PERSONAL_HOST + '/')));
  assert.equal(calls[0].headers.get('Authorization'), `ApiKey ${key}`);
  assert.equal(calls[1].headers.get('Authorization'), `Bearer ${token}`);
  assert.equal(rows[0].data.startedAt, '2026-12-20T11:30:00.000Z');
  assert.equal(rows[0].data.distanceMeters, 10000);
  assert.equal(rows[0].data.avgCadenceRpm, 90);
  assert.equal(rows[0].data.timerSeconds, null);
  assert.deepEqual(rows[0].data.samples, []);
  assert.equal(JSON.stringify(rows).includes('Latitude'), false);
  assert.equal(JSON.stringify(rows).includes('ownerFullName'), false);
});
test('Personal: ausências, zero, unidades e datas/IDs inválidos não são estimados', () => {
  const normalized = normalizePersonalActivity({
    activityId: 1,
    ownerId: 2,
    startTimeGMT: '2026-12-20 11:30:00',
    distance: 0,
  });
  assert.equal(normalized.data.distanceMeters, 0);
  assert.equal(normalized.data.durationSeconds, null);
  assert.equal(normalized.data.avgHeartRateBpm, null);
  assert.equal(normalized.data.sport, 'other');
  for (const extra of [
    { activityId: Number.MAX_SAFE_INTEGER + 1 },
    { ownerId: 0 },
    { startTimeGMT: '2026-02-30 11:30:00' },
    { startTimeGMT: '2026-12-20T11:30:00-03:00' },
  ])
    assert.throws(() => normalizePersonalActivity({ ...activity, ...extra }));
  const bike = normalizePersonalActivity({
    ...activity,
    activityType: { typeKey: 'cycling' },
    averageBikingCadenceInRevPerMinute: 90,
  });
  assert.equal(bike.data.avgCadenceRpm, 90);
});
test('Personal: falhas upstream são sanitizadas e 429 preserva Retry-After sem retry cego', async () => {
  for (const status of [401, 403, 429, 500, 302]) {
    let calls = 0;
    const provider = new GarminPersonalProvider(async () => {
      calls++;
      return new Response('upstream-secret-value', {
        status,
        headers: { 'Retry-After': '120' },
      });
    });
    await assert.rejects(provider.authorize(key, 'fp'), (error) => {
      assert.ok(error instanceof ProviderFailure);
      assert.equal(error.message.includes('upstream-secret-value'), false);
      if (status === 429) assert.equal(error.retryAfterSeconds, 120);
      return true;
    });
    assert.equal(calls, 1);
  }
  const provider = new GarminPersonalProvider(async () => {
    throw new Error('secret transport failure');
  });
  await assert.rejects(
    provider.authorize(key, 'fp'),
    (error) =>
      error instanceof ProviderFailure &&
      error.code === 'personal_network_unavailable',
  );
});
test('Personal: corpo realmente lido é limitado e JWT inválido/expirado falha fechado', async () => {
  for (const text of [
    'x'.repeat(16001),
    'not-a-token',
    `e30.${Buffer.from('{"exp":1}').toString('base64url')}.sig`,
  ]) {
    const provider = new GarminPersonalProvider(async () => new Response(text));
    await assert.rejects(provider.authorize(key, 'fp'), ProviderFailure);
  }
  const provider = new GarminPersonalProvider(async () =>
    Response.json([{ ...activity }, { ...activity }]),
  );
  await assert.rejects(
    provider.activities({
      accessToken: token,
      expiresAt: new Date(Date.now() + 60000).toISOString(),
      fingerprint: 'fp',
    }),
    (error) =>
      error instanceof ProviderFailure &&
      error.code === 'personal_ambiguous_account',
  );
});
test('Personal: configuração bloqueia produção, outros modos, origem/bind públicos e dono inválido', () => {
  const env = {
    DATABASE_URL: 'postgres://localhost/test',
    AUTH_MODE: 'local',
    GARMIN_PROVIDER: 'personal',
    GARMIN_PERSONAL_OWNER_COACH_ID: randomUUID(),
    GARMIN_PERSONAL_API_KEY: key,
    AUTH_SECRET: randomBytes(32).toString('base64'),
    GARMIN_TOKEN_KEY: randomBytes(32).toString('base64'),
  };
  assert.equal(readConfig(env).GARMIN_PROVIDER, 'personal');
  for (const extra of [
    { NODE_ENV: 'production', APP_ORIGIN: 'https://localhost' },
    { AUTH_MODE: 'demo' },
    { API_HOST: '0.0.0.0' },
    { APP_ORIGIN: 'https://example.test' },
    { GARMIN_PERSONAL_OWNER_COACH_ID: '' },
    { GARMIN_TOKEN_KEY: '' },
  ])
    assert.throws(() => readConfig({ ...env, ...extra }));
});
