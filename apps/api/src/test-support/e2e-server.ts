// Apenas o Playwright inicia este entrypoint; não existe env que habilite fixture no main.
import { createTestApp } from './test-app.js';
if (process.env.NODE_ENV === 'production')
  throw new Error('Servidor E2E proibido em produção.');
const server = await createTestApp(
  3001,
  process.env.E2E_AUTH_MODE === 'local'
    ? 'http://127.0.0.1:3102'
    : 'http://127.0.0.1:3000',
  process.env.E2E_AUTH_MODE === 'local'
    ? 'local'
    : process.env.E2E_AUTH_MODE === 'demo'
      ? 'demo'
      : 'google',
  true,
);
// Relacionamentos de E2E usam identidades sintéticas; dados reais nunca são seeds.
for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.once(signal, async () => {
    await server.close();
    process.exit(0);
  });
