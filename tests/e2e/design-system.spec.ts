import { test, expect, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { cleanupPersonalFixture } from './helpers/personal-fixture';
import { chooseOption } from './helpers/controls';
const output = '/tmp/balducore-design-review';
async function login(page: Page) {
  await page.goto('/login');
  await page
    .getByLabel('E-mail', { exact: true })
    .fill('personal-e2e@balducore.test');
  await page
    .getByLabel('Senha', { exact: true })
    .fill('Frase de teste somente E2E!');
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page).toHaveURL('/');
}
test.afterAll(cleanupPersonalFixture);
test('controles próprios: teclado, envio de filtros, calendário e cadastro modal', async ({
  page,
}) => {
  await mkdir(output, { recursive: true });
  await login(page);
  await page.goto('/');
  await expect(
    page.getByRole('button', { name: /Modo (claro|escuro)/ }),
  ).toHaveCount(1);
  await expect(
    page.getByRole('button', { name: 'Aplicar modalidade' }),
  ).toHaveCount(0);
  await chooseOption(
    page.getByRole('combobox', { name: 'Modalidade', exact: true }),
    'running',
  );
  await expect(page).toHaveURL(/sport=running/);
  await expect(
    page.getByRole('combobox', { name: 'Modalidade', exact: true }),
  ).toContainText('Corrida');
  await page.getByLabel('Ações: Atividades recentes', { exact: true }).click();
  await expect(
    page.getByRole('link', { name: 'Ver histórico', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Ver alunos', exact: true }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(
    page.getByRole('link', { name: 'Ver histórico', exact: true }),
  ).not.toBeVisible();
  await expect(
    page.locator('.desktop-sidebar .sidebar-footer'),
  ).not.toContainText('BalduCore');
  await expect(page.locator('.dashboard-refresh')).not.toContainText('UTC');
  await page.goto('/alunos');
  await expect(page.locator('select')).toHaveCount(0);
  const status = page.getByRole('combobox', { name: 'Vínculo', exact: true });
  await status.focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('listbox')).toBeVisible();
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(status).toContainText('Pendente');
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await expect(page).toHaveURL(/status=pending/);
  await status.click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await expect(status).toBeFocused();
  await page.getByRole('button', { name: 'Novo aluno', exact: true }).click();
  await expect(
    page.getByRole('dialog', { name: 'Cadastrar aluno' }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(
    page.getByRole('button', { name: 'Novo aluno', exact: true }),
  ).toBeFocused();
  await page.getByRole('button', { name: 'Novo aluno', exact: true }).click();
  await page.screenshot({
    path: `${output}/cadastro-light.png`,
    fullPage: true,
  });
  await page
    .getByLabel('Nome completo', { exact: true })
    .fill('Aluno REVISÃO VISUAL');
  await page
    .getByLabel('E-mail', { exact: true })
    .fill('visual-review@balducore.test');
  await page
    .getByRole('button', { name: 'Cadastrar aluno', exact: true })
    .click();
  await expect(page).toHaveURL(/\/alunos\/[^/?]+$/);
  await expect(
    page.getByRole('heading', { name: 'Aluno REVISÃO VISUAL', exact: true }),
  ).toBeVisible();
  await page.goto('/atividades');
  await expect(page.locator('select,input[type=date]')).toHaveCount(0);
  await page
    .getByRole('button', { name: 'Abrir calendário: De', exact: true })
    .click();
  const calendar = page.getByRole('dialog', {
    name: 'Calendário: De',
    exact: true,
  });
  await expect(calendar).toBeVisible();
  await calendar
    .getByRole('button', { name: 'Mês anterior', exact: true })
    .click();
  await calendar.locator('[data-current=true]').first().click();
  await expect(calendar).toHaveCount(0);
  await expect(
    page.getByRole('textbox', { name: 'De', exact: true }),
  ).toHaveValue(/^\d{2}\/\d{2}\/\d{4}$/);
  await chooseOption(
    page.getByRole('combobox', { name: 'Modalidade', exact: true }),
    'running',
  );
  await page.getByRole('button', { name: 'Filtrar', exact: true }).click();
  await expect(page).toHaveURL(/sport=running/);
  expect(new URL(page.url()).searchParams.get('from')).toMatch(
    /^\d{4}-\d{2}-\d{2}$/,
  );
});
test('revisão visual: telas, fontes, dois temas e três larguras sem overflow', async ({
  page,
}) => {
  await mkdir(output, { recursive: true });
  await page.goto('/login');
  await page.screenshot({ path: `${output}/login-v3.png`, fullPage: true });
  await login(page);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const students = await (await page.request.get('/api/athletes')).json();
  const id = students.items[0]?.id;
  const routes = [
    '/',
    '/alunos',
    '/atividades',
    '/analise-esportiva',
    '/monitoramento',
    '/configuracoes',
    ...(id ? [`/alunos/${id}`] : []),
  ];
  for (const width of [1440, 1024, 390])
    for (const theme of ['light', 'dark'])
      for (const route of routes) {
        await page.setViewportSize({ width, height: 1050 });
        await page.evaluate((t) => {
          localStorage.setItem('balducore-theme', t);
          document.documentElement.dataset.theme = t;
        }, theme);
        await page.goto(route);
        await page.evaluate(() => document.fonts.ready);
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth + 1,
          ),
          `${route} ${theme} ${width}`,
        ).toBe(true);
        const slug =
          route === '/' ? 'dashboard' : route.replaceAll('/', '-').slice(1);
        await page.screenshot({
          path: `${output}/${slug}-${theme}-${width}.png`,
          fullPage: true,
        });
      }
  await page.setViewportSize({ width: 1440, height: 1050 });
  await page.goto('/alunos');
  await page.getByRole('combobox', { name: 'Vínculo', exact: true }).click();
  await page.screenshot({ path: `${output}/select-dark.png`, fullPage: true });
  await page.keyboard.press('Escape');
  expect(
    await page.evaluate(() => getComputedStyle(document.body).fontFamily),
  ).not.toMatch(/^Arial/);
  expect(errors).toEqual([]);
});
