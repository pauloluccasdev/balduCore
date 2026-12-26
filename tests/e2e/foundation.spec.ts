import { test, expect } from '@playwright/test';
test.beforeEach(async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('link', { name: 'Entrar com Google' }).click();
  await expect(page).toHaveURL('/');
});
test('início objetivo, tema persistido, navegação e ausência de overflow', async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: 'Início', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Atividades recentes', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Criar treino · em breve' }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'Interpretação por IA adiada' }),
  ).toHaveCount(0);
  const skip = page.getByRole('link', { name: 'Pular para o conteúdo' });
  await skip.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.screenshot({
    path: testInfo.outputPath('dashboard-dark.png'),
    fullPage: true,
  });
  await page.getByRole('button', { name: 'Modo claro' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.getByRole('button', { name: 'Modo escuro' })).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath('dashboard-light.png'),
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
  ).toBe(true);
  if (testInfo.project.name === 'mobile') {
    await page.getByRole('button', { name: 'Abrir menu' }).click();
    const menu = page.getByRole('dialog', { name: 'Menu de navegação' });
    await expect(menu).toBeVisible();
    await expect(menu.getByText('Alunos', { exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).not.toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Abrir menu' }),
    ).toBeFocused();
  } else {
    await expect(
      page.getByRole('navigation', { name: 'Navegação principal' }),
    ).toBeVisible();
  }
  await page.goto('/alunos');
  await page.getByRole('link', { name: 'Pular para o conteúdo' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();
  expect(errors).toEqual([]);
});
test('mesma origem → proxy Next → Nest → Prisma → PostgreSQL', async ({
  request,
}) => {
  const response = await request.get('/api/health/ready');
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ status: 'ok', database: 'up' });
  expect(response.headers()['cache-control']).toBe('no-store');
  const absent = await request.get('/api/athletes');
  expect(absent.status()).toBe(401);
});
