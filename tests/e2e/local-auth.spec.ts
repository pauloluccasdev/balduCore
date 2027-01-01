import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
const { Client } = createRequire(`${process.cwd()}/apps/api/package.json`)(
  'pg',
);
const email = `local-browser-${randomUUID()}@example.test`;
const password = `Frase de teste ${randomUUID()}`;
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
    const { rows } = await db.query(
      'SELECT "coachId" FROM "LocalCredential" WHERE email = $1',
      [email],
    );
    if (rows[0]) {
      await db.query('DELETE FROM "AuditLog" WHERE "coachId" = $1', [
        rows[0].coachId,
      ]);
      await db.query('DELETE FROM "Coach" WHERE id = $1 AND issuer = $2', [
        rows[0].coachId,
        'urn:balducore:local',
      ]);
    }
    await db.query('COMMIT');
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    await db.end();
  }
});
test('primeiro cadastro e login local em desktop, tablet e celular; temas, erros e logout', async ({
  browser,
}) => {
  const initial = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });
  const page = await initial.newPage();
  await page.goto('/login');
  await expect(
    page.getByRole('heading', { name: 'Crie sua conta.' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: /Treinador Demo/ }),
  ).toHaveCount(0);
  await page
    .getByLabel('Nome', { exact: true })
    .fill('Treinador de teste local');
  await page.getByLabel('E-mail', { exact: true }).fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Criar minha conta' }).click();
  await expect(page.getByRole('status')).toContainText('Conta criada.');
  await page.reload();
  await expect(
    page.getByRole('button', { name: 'Criar minha conta' }),
  ).toHaveCount(0);
  await initial.close();
  for (const width of [1440, 834, 390]) {
    const context = await browser.newContext({
      viewport: { width, height: 1000 },
    });
    const tab = await context.newPage();
    const errors: string[] = [];
    tab.on('pageerror', (error) => errors.push(error.message));
    await tab.goto('/alunos');
    await expect(tab).toHaveURL('/login');
    for (const theme of ['dark', 'light']) {
      await tab.evaluate((theme) => {
        document.documentElement.dataset.theme = theme;
      }, theme);
      expect(
        await tab.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true);
    }
    await tab.getByLabel('E-mail', { exact: true }).fill(email);
    await tab
      .getByLabel('Senha', { exact: true })
      .fill(width === 1440 ? password + 'errada' : password);
    if (width === 1440) {
      await tab.getByRole('button', { name: 'Entrar', exact: true }).click();
      await expect(
        tab
          .getByRole('alert')
          .filter({ hasText: 'Confira seu e-mail e senha.' }),
      ).toContainText('Confira seu e-mail e senha.');
      await tab.getByLabel('Senha', { exact: true }).fill(password);
    }
    await tab.getByRole('button', { name: 'Entrar', exact: true }).click();
    await expect(tab).toHaveURL('/');
    const session = await context.request.get('/api/auth/session');
    expect(session.status()).toBe(200);
    const principal = await session.json();
    expect(principal.mode).toBe('local');
    expect(principal.isSynthetic).toBe(false);
    await tab.goto('/configuracoes');
    await expect(
      tab.getByText('Acesso por e-mail e senha.', { exact: true }),
    ).toBeVisible();
    await tab.getByRole('button', { name: 'Sair', exact: true }).click();
    await expect(tab).toHaveURL('/login');
    expect((await context.request.get('/api/auth/session')).status()).toBe(401);
    expect(errors).toEqual([]);
    await context.close();
  }
});
