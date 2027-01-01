// Apenas o Playwright inicia este entrypoint; não existe env que habilite fixture no main.
import { GarminPersonalProvider } from '../modules/garmin-connections/personal-provider.js';
import { hashPassword } from '../modules/auth/local-credentials.js';
import { createTestApp } from './test-app.js';
if (process.env.NODE_ENV === 'production')
  throw new Error('Servidor E2E proibido em produção.');
const personalMode = process.env.E2E_AUTH_MODE === 'personal';
const ownerId = '00000000-0000-4000-8000-000000000014';
const personalProvider = personalMode
  ? new GarminPersonalProvider(async (input) => {
      const url = String(input);
      if (url.includes('/token'))
        return new Response(
          `e30.${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')}.signature`,
        );
      if (url.endsWith('/settings'))
        return Response.json({ displayName: 'Titular TESTE ISOLADO' });
      return Response.json([
        {
          activityId: 789,
          ownerId: 456,
          startTimeGMT: new Date().toISOString().slice(0, 19).replace('T', ' '),
          activityType: { typeKey: 'running' },
          distance: 10000,
          duration: 3600,
          averageHR: 145,
        },
      ]);
    })
  : undefined;
const server = await createTestApp(
  3001,
  process.env.E2E_APP_ORIGIN ??
    (personalMode || process.env.E2E_AUTH_MODE === 'local'
      ? 'http://127.0.0.1:3102'
      : 'http://127.0.0.1:3000'),
  personalMode || process.env.E2E_AUTH_MODE === 'local'
    ? 'local'
    : process.env.E2E_AUTH_MODE === 'demo'
      ? 'demo'
      : 'google',
  true,
  false,
  personalProvider
    ? {
        ownerCoachId: ownerId,
        key: 'synthetic-key-e2e-only',
        provider: personalProvider,
      }
    : undefined,
);
if (personalMode)
  await server.database.client.coach.create({
    data: {
      id: ownerId,
      issuer: 'urn:balducore:local',
      subject: 'personal-e2e-isolated',
      name: 'Arthur TREINADOR TESTE',
      email: 'personal-e2e@balducore.test',
      localCredential: {
        create: {
          email: 'personal-e2e@balducore.test',
          passwordHash: await hashPassword('Frase de teste somente E2E!'),
        },
      },
    },
  });
// Relacionamentos de E2E usam identidades sintéticas; dados reais nunca são seeds.
for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.once(signal, async () => {
    await server.close();
    process.exit(0);
  });
