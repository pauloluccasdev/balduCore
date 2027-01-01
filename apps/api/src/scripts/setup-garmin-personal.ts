import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync, renameSync, unlinkSync } from 'node:fs';
import { resolve } from 'node:path';
import { readConfig } from '../config.js';
import { createDatabase } from '../database.js';
let temporary: string | undefined;
let database: ReturnType<typeof createDatabase> | undefined;
try {
  const config = readConfig(process.env);
  const origin = new URL(config.APP_ORIGIN),
    url = new URL(config.DATABASE_URL);
  if (
    config.AUTH_MODE !== 'local' ||
    config.NODE_ENV === 'production' ||
    !['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname) ||
    !['localhost', '127.0.0.1', '::1'].includes(config.API_HOST) ||
    !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
    !config.GARMIN_PERSONAL_API_KEY
  )
    throw new Error();
  database = createDatabase(config.DATABASE_URL);
  const coaches = await database.client.coach.findMany({
    where: {
      enabled: true,
      issuer: 'urn:balducore:local',
      localCredential: { isNot: null },
    },
    select: { id: true },
  });
  const owner =
    config.GARMIN_PERSONAL_OWNER_COACH_ID ||
    (coaches.length === 1 ? coaches[0].id : '');
  if (!owner || !coaches.some((c) => c.id === owner)) throw new Error();
  const values = {
    GARMIN_PROVIDER: 'personal',
    GARMIN_PERSONAL_OWNER_COACH_ID: owner,
    GARMIN_TOKEN_KEY:
      config.GARMIN_TOKEN_KEY || randomBytes(32).toString('base64'),
  };
  readConfig({ ...process.env, ...values });
  if (
    await database.client.personalDataAccess.count({
      where: { coachId: { not: owner }, withdrawnAt: null },
    })
  )
    throw new Error();
  const path = resolve('../../.env');
  let content = readFileSync(path, 'utf8');
  for (const [key, value] of Object.entries(values)) {
    const pattern = new RegExp(`^${key}=.*$`, 'm');
    content = pattern.test(content)
      ? content.replace(pattern, () => `${key}=${value}`)
      : `${content.trimEnd()}\n${key}=${value}\n`;
  }
  temporary = `${path}.personal-${randomUUID()}.tmp`;
  writeFileSync(temporary, content, { mode: 0o600, flag: 'wx' });
  renameSync(temporary, path);
  temporary = undefined;
  console.log(
    'Garmin Personal preparada somente para o titular local. Reinicie API e worker e abra o perfil do aluno do teste e confirme a conexão. Nenhuma atividade foi importada.',
  );
} catch {
  console.error(
    'Não foi possível configurar Garmin Personal. Verifique a chave privada, login local, conta titular, banco migrado e origem/bind loopback. Nenhum segredo foi exibido.',
  );
  process.exitCode = 1;
} finally {
  if (temporary)
    try {
      unlinkSync(temporary);
    } catch {}
  await database?.close();
}
