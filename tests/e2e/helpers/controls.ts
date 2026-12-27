import type { Locator, Page } from '@playwright/test';
export async function chooseOption(control: Locator, value: string) {
  await control.click();
  // Seleção por valor mantém os testes independentes da tradução do rótulo.
  await control
    .page()
    .getByRole('listbox')
    .locator(`[role="option"][data-value="${value}"]`)
    .click();
}
export async function openAthleteForm(page: Page) {
  const trigger = page.getByRole('button', { name: 'Novo aluno', exact: true });
  if (await trigger.isVisible()) await trigger.click();
}
