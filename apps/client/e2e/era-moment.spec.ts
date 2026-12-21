import { expect, test } from '@playwright/test';
import { dayAndLamplight, openTown, townShot, type TownHook } from './town';

// The day the Town Charter is sealed the Age of Steam begins, and the game says so once: a title
// card over the valley, a title page in the Chronicle, and the board's list of what the age opened,
// lane by lane. The card is a moment: it waits its turn, closes to the valley and does not come back.

test('the Age of Steam opens with a title card, once @smoke', async ({ page }) => {
  await openTown(page, 'sealed', 'stopped');
  const card = page.getByTestId('era-card');
  await expect(card).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('era-title')).toContainText('Age of Steam');
  await expect(page.getByTestId('era-card-hearth')).toBeVisible();
  await expect(page.getByTestId('era-card-ledger')).toBeVisible();
  await dayAndLamplight(page, 'era-card');

  // It leads to the board's list of what the age opened.
  await page.getByTestId('era-card-board').click();
  await expect(card).toBeHidden();
  await expect(page.getByTestId('era-opened')).toBeVisible();
  await expect(page.getByTestId('era-opened-hearth')).toBeVisible();
  await expect(page.getByTestId('era-opened-ledger')).toBeVisible();
  await townShot(page, 'era-opened');

  // Once: closing the board does not bring the card back.
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1500);
  await expect(card).toBeHidden();
  expect(
    await page.evaluate(() => (window.__qoti as unknown as TownHook).ui()?.eraCard?.value ?? null),
  ).toBeNull();
});

test('the Chronicle opens the age with a title page', async ({ page }) => {
  await openTown(page, 'sealed', 'stopped');
  await page.getByTestId('era-card-close').click();
  await page.evaluate(() => (window.__qoti as unknown as TownHook).openPanel('chronicle'));
  const title = page.getByTestId('chronicle-chapter');
  await expect(title).toBeVisible();
  await expect(title).toContainText('Age of Steam');
  await townShot(page, 'chronicle-chapter');
});

test('a town still in the first age shows no title card', async ({ page }) => {
  await openTown(page, 'claimed', 'stopped');
  await page.waitForTimeout(2500);
  await expect(page.getByTestId('era-card')).toBeHidden();
});
