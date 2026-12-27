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
