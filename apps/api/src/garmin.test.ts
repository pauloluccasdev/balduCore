import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import {
  GarminMockProvider,
  ProviderFailure,
} from './modules/garmin-connections/provider.js';
import { readConfig } from './config.js';
test('mock: assinatura de corpo bruto e prazo; nenhuma métrica ausente é inventada', async () => {
  const provider = new GarminMockProvider(randomBytes(32).toString('base64'));
  const timestamp = String(Math.floor(Date.now() / 1000));
  const raw = Buffer.from(
    JSON.stringify({
      deliveryId: 'delivery',
      accountId: 'mock-account',
      kind: 'activity',
      activity: {
        externalId: 'activity',
        revision: 1,
        sport: 'running',
        startedAt: '2026-11-18T12:00:00Z',
        durationSeconds: null,
        distanceMeters: null,
      },
    }),
  );
  const signature = provider.signature(raw, timestamp);
  const parsed = provider.verifyDelivery(raw, timestamp, signature);
  const normalized = await provider.normalize(parsed, 1);
  assert.equal(normalized.distanceMeters, null);
  assert.equal(normalized.durationSeconds, null);
  assert.equal(normalized.isSynthetic, true);
  assert.throws(() =>
    provider.verifyDelivery(
      Buffer.from(raw.toString() + ' '),
      timestamp,
      signature,
    ),
  );
  assert.throws(() =>
    provider.verifyDelivery(raw, timestamp, signature, Date.now() + 600_000),
  );
  assert.throws(() => provider.verifyDelivery(raw, timestamp, 'invalid'));
  await assert.rejects(
    provider.normalize({ ...parsed, activity: {} }, 1),
    (error) => error instanceof ProviderFailure && !error.retryable,
  );
  await assert.rejects(
    provider.normalize({ ...parsed, failure: 'transient' }, 1),
    (error) => error instanceof ProviderFailure && error.retryable,
  );
  assert.equal(
    (await provider.normalize({ ...parsed, failure: 'transient' }, 3))
      .externalId,
    'activity',
  );
});
test('mock exige demo local, chaves estáveis e namespace válido, sem habilitar provider oficial', () => {
  const base = {
    DATABASE_URL: 'postgres://localhost/test',
    AUTH_MODE: 'demo',
    GARMIN_PROVIDER: 'mock',
    GARMIN_TOKEN_KEY: randomBytes(32).toString('base64'),
    GARMIN_MOCK_SIGNING_KEY: randomBytes(32).toString('base64'),
  };
  assert.equal(readConfig(base).GARMIN_PROVIDER, 'mock');
  for (const invalid of [
    { AUTH_MODE: 'google' },
    { NODE_ENV: 'production' },
    { GARMIN_TOKEN_KEY: '' },
    { GARMIN_MOCK_SIGNING_KEY: '' },
    { GARMIN_QUEUE_NAMESPACE: 'invalid.name' },
    { GARMIN_PROVIDER: 'official' },
  ])
    assert.throws(() => readConfig({ ...base, ...invalid }));
});

import {
  garminSender,
  receiveBusinessPush,
} from './modules/garmin-connections/business-push.js';
import {
  prescription,
  workoutBody,
} from './modules/garmin-connections/training.controller.js';
test('entrega Business valida origem e rejeita callback fora do domínio antes de persistir', async () => {
  assert.equal(garminSender('::ffff:204.77.163.244'), true);
  assert.equal(garminSender('127.0.0.1'), false);
  await assert.rejects(
    receiveBusinessPush({} as never, {
      activityFiles: [
        {
          userId: 'user',
          summaryId: '123-file',
          activityId: 123,
          fileType: 'FIT',
          callbackURL:
            'https://example.org/wellness-api/rest/activityFile?id=123&token=abc',
        },
      ],
    }),
  );
});
test('prescrição por tempo preserva a ordem das etapas e converte minutos em segundos', () => {
  const plan = prescription.parse({
    id: '71a6b4bf-93b5-45c2-adcf-bcb8ba48b8e0',
    name: 'Rodagem',
    date: '2027-01-01',
    sport: 'RUNNING',
    steps: [
      { intensity: 'WARMUP', minutes: 5 },
      { intensity: 'ACTIVE', minutes: 20 },
    ],
  });
  const steps = workoutBody(plan).segments[0].steps;
  assert.deepEqual(
    steps.map((s) => [s.stepOrder, s.intensity, s.durationValue]),
    [
      [1, 'WARMUP', 300],
      [2, 'ACTIVE', 1200],
    ],
  );
  assert.equal(
    prescription.safeParse({ ...plan, date: '2027-02-30' }).success,
    false,
  );
});

import { GarminBusinessOAuth } from './modules/garmin-connections/business-oauth.js';
test('OAuth aceita prazo numérico em texto e ausência do prazo de renovação', async () => {
  const replies = [
    { access_token: 'access', refresh_token: 'refresh', expires_in: '3600' },
    { userId: 'athlete' },
    ['ACTIVITY_EXPORT'],
  ];
  const oauth = new GarminBusinessOAuth(
    readConfig({
      DATABASE_URL: 'postgres://localhost/test',
      AUTH_MODE: 'demo',
    }),
    async () => Response.json(replies.shift()),
  );
  const credentials = await oauth.exchange('code', 'verifier');
  assert.equal(credentials.accountId, 'athlete');
  assert.equal(credentials.refreshExpiresAt, undefined);
  assert.deepEqual(credentials.permissions, ['ACTIVITY_EXPORT']);
});

test('OAuth interpreta permissões no objeto retornado pela Garmin', async () => {
  const oauth = new GarminBusinessOAuth(
    readConfig({
      DATABASE_URL: 'postgres://localhost/test',
      AUTH_MODE: 'demo',
    }),
    async () => Response.json({ permissions: ['ACTIVITY_EXPORT'] }),
  );
  assert.deepEqual(await oauth.permissions('access'), ['ACTIVITY_EXPORT']);
});

test('natação em piscina aceita etapas de até 59 minutos e publica o segmento aquático', () => {
  const plan = prescription.parse({
    id: '71a6b4bf-93b5-45c2-adcf-bcb8ba48b8e0',
    name: 'Piscina',
    date: '2027-01-05',
    sport: 'LAP_SWIMMING',
    steps: [{ intensity: 'ACTIVE', minutes: 59 }],
  });
  const workout = workoutBody(plan);
  assert.equal(workout.sport, 'LAP_SWIMMING');
  assert.equal(workout.segments[0].sport, 'LAP_SWIMMING');
  assert.equal(workout.segments[0].steps[0].intensity, 'MAIN');
  assert.equal(workout.segments[0].steps[0].durationValue, 3540);
  assert.equal(
    prescription.safeParse({
      ...plan,
      steps: [{ intensity: 'ACTIVE', minutes: 60 }],
    }).success,
    false,
  );
});

test('séries de piscina preservam 2.500 m e descansos entre repetições', () => {
  const series = [
    [4, 50, 20],
    [5, 200, 60],
    [5, 100, 30],
    [3, 200, 60],
    [4, 50, 20],
  ].map(([reps, meters, rest]) => ({ reps, meters, rest }));
  const plan = prescription.parse({
    id: '71a6b4bf-93b5-45c2-adcf-bcb8ba48b8e0',
    name: 'Piscina',
    date: '2027-01-01',
    sport: 'LAP_SWIMMING',
    poolLength: 25,
    steps: [],
    series,
  });
  const steps = workoutBody(plan).segments[0].steps;
  assert.equal(workoutBody(plan).poolLength, 25);
  assert.equal(workoutBody(plan).poolLengthUnit, 'METER');
  assert.match(workoutBody(plan).description ?? '', /4 × 50 m/);
  assert.equal(steps.length, 41);
  assert.equal(
    steps
      .filter((s) => s.durationType === 'DISTANCE')
      .reduce((n, s) => n + s.durationValue, 0),
    2500,
  );
  assert.equal(steps[1].durationValue, 20);
  assert.equal(steps.at(-1)?.intensity, 'MAIN');
});
