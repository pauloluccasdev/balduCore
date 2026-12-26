import { test, expect } from '@playwright/test';
import { createRequire } from 'node:module';
const { Client } = createRequire(`${process.cwd()}/apps/api/package.json`)(
  'pg',
);
const ownerId = '00000000-0000-4000-8000-000000000014';
test.afterAll(async () => {
  const url = process.env.TEST_DATABASE_URL;
  if (
    !url ||
    !process.env.DATABASE_URL ||
    new URL(url).pathname === new URL(process.env.DATABASE_URL).pathname
  )
    throw new Error('Banco E2E deve ser isolado.');
  const db = new Client({ connectionString: url });
  await db.connect();
  try {
    await db.query('BEGIN');
    for (const table of [
      'MonitoringEvent',
      'SportsAnalysis',
      'ActivitySample',
      'ActivitySplit',
      'Activity',
      'IntegrationEvent',
      'GarminConnection',
      'PersonalDataAccess',
      'CoachAthleteRelationship',
      'Athlete',
      'AuditLog',
    ])
      await db.query(`DELETE FROM "${table}" WHERE "coachId"=$1`, [ownerId]);
    await db.query('DELETE FROM "Coach" WHERE id=$1 AND email=$2', [
      ownerId,
      'personal-e2e@balducore.test',
    ]);
    await db.query('COMMIT');
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    await db.end();
  }
});
test('Garmin pessoal: conectar, sincronizar pela fila, consultar origem e encerrar o acesso em desktop/mobile', async ({
  page,
}) => {
  await page.goto('/login');
  await page
    .getByLabel('E-mail', { exact: true })
    .fill('personal-e2e@balducore.test');
  await page
    .getByLabel('Senha', { exact: true })
    .fill('Frase de teste somente E2E!');
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page).toHaveURL('/');
  await page.goto('/configuracoes');
  await expect(
    page.getByRole('heading', { name: 'Garmin Personal — minha conta' }),
  ).toBeVisible();
  const connect = page.getByRole('button', {
    name: 'Conectar minha Garmin',
    exact: true,
  });
  await expect(connect).toBeDisabled();
  await page.getByRole('checkbox').check();
  await connect.click();
  await expect(
    page.getByText(
      'Garmin conectada. Você já pode sincronizar suas atividades.',
      { exact: true },
    ),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Sincronizar atividades recentes' })
    .click();
  await expect(
    page.getByText('Última sincronização concluída.', { exact: true }),
  ).toBeVisible({ timeout: 20000 });
  await page.getByRole('link', { name: 'Ver minhas atividades' }).click();
  await expect(
    page.locator('td').getByText('Garmin Personal', { exact: true }).first(),
  ).toBeVisible();
  await expect(
    page.getByText('Dado real', { exact: true }).first(),
  ).toBeVisible();
  await page.goto('/configuracoes');
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.getByText('Encerrar acesso pessoal', { exact: true }).click();
  await page
    .getByRole('button', { name: 'Desconectar minha Garmin', exact: true })
    .click();
  await expect(
    page.getByText('Acesso local encerrado.', { exact: false }),
  ).toBeVisible();
  const list = await page.request.get('/api/activities');
  expect(list.status()).toBe(200);
  expect((await list.json()).total).toBe(0);
});
