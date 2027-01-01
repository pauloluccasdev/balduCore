import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import {
  hashPassword,
  verifyPassword,
  localSetupSchema,
} from './modules/auth/local-credentials.js';
import { readConfig } from './config.js';
test('Argon2id: salt individual, formato versionado e verificação sem normalizar senha', async () => {
  const password = 'Uma frase longa de teste! ';
  const a = await hashPassword(password);
  const b = await hashPassword(password);
  assert.notEqual(a, b);
  assert.match(a, /^\$argon2id\$v=19\$m=65536,t=3,p=1\$/);
  assert.equal(await verifyPassword(a, password), true);
  assert.equal(await verifyPassword(a, password.trim()), false);
  assert.equal(await verifyPassword(a, 'Senha errada de teste'), false);
  assert.equal(
    localSetupSchema.safeParse({
      name: 'Coach',
      email: 'coach@example.test',
      password: 'short',
    }).success,
    false,
  );
  assert.equal(
    localSetupSchema.safeParse({
      name: 'Coach',
      email: 'coach@example.test',
      password,
      coachId: 'injected',
    }).success,
    false,
  );
});
test('local exige segredo persistente e configuração inicial rejeita produção/bind/origem públicos', () => {
  const env = {
    DATABASE_URL: 'postgres://localhost/test',
    AUTH_MODE: 'local',
    AUTH_SECRET: randomBytes(32).toString('base64'),
    LOCAL_SETUP_ENABLED: 'true',
  };
  assert.equal(readConfig(env).AUTH_MODE, 'local');
  for (const extra of [
    { AUTH_SECRET: '' },
    { NODE_ENV: 'production', APP_ORIGIN: 'https://localhost' },
    { API_HOST: '0.0.0.0' },
    { APP_ORIGIN: 'https://public.example' },
    { AUTH_MODE: 'demo' },
  ])
    assert.throws(() => readConfig({ ...env, ...extra }));
  assert.equal(
    readConfig({
      ...env,
      LOCAL_SETUP_ENABLED: 'false',
      NODE_ENV: 'production',
      APP_ORIGIN: 'https://example.test',
      API_HOST: '0.0.0.0',
    }).AUTH_MODE,
    'local',
  );
});
