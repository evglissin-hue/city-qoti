import { expect, test } from '@playwright/test';
import { openTown, townShot, type TownHook } from './town';

// Smoke is a thing of the Age of Steam: both lenses list its overlay from the day the age begins and
// not before. Picking it washes the valley where the mills smoke; picking it again puts it away.

const overlay = () => (window.__qoti as unknown as TownHook).ui()?.overlay?.value ?? null;

for (const lens of ['ledger', 'hearth'] as const) {
  test(`the smoke overlay is on the ${lens} lens's list in the Age of Steam`, async ({ page }) => {
    await openTown(page, 'sealed', 'stopped');
    await page.getByTestId('era-card-close').click();
    await page.evaluate((l) => (window.__qoti as unknown as TownHook).setLens(l), lens);
    await page.getByTestId('overlays').click();
    const pick = page.getByTestId('overlay-smoke');
    await expect(pick).toBeVisible();
    await pick.click();
    await expect.poll(() => page.evaluate(overlay)).toBe('smoke');
    await townShot(page, `smoke-${lens}`);
  });
}

test('before the Age of Steam nobody offers a smoke overlay', async ({ page }) => {
  await openTown(page, 'claimed', 'stopped');
  await page.evaluate(() => (window.__qoti as unknown as TownHook).setLens('ledger'));
  await page.getByTestId('overlays').click();
  await expect(page.getByTestId('overlay-list')).toBeVisible();
  await expect(page.getByTestId('overlay-smoke')).toHaveCount(0);
});
