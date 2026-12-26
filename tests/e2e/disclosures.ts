import type { Page } from '@playwright/test';
// Cenários avançados abrem os controles pela mesma interação disponível ao treinador.
export async function openTools(page: Page) {
  for (let pass = 0; pass < 3; pass++) {
    for (const summary of await page.locator('details > summary').all()) {
      if (!(await summary.isVisible())) continue;
      if (
        await summary
          .locator('..')
          .evaluate((element) => (element as HTMLDetailsElement).open)
      )
        continue;
      if ((await summary.textContent())?.trim() === 'Evidências e regra')
        continue;
      await summary.click();
    }
  }
}
