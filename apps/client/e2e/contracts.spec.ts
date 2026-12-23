import { expect, test, type Page } from '@playwright/test';
import { dayAndLamplight, openTown, townShot, type TownHook } from './town';

// A neighbor's contract from the player's chair: the offer waits among the trade page's orders with
// what it asks, what the town holds and what a short delivery costs; taking it on turns the row into
// a progress line; undo takes the answer back while nothing has been sent, and so does the row's own
// undo after a decline. The clock is stopped, so no cart loads between the click and the reading.

const agreement = (page: Page) =>
  page.evaluate(() => (window.__qoti as unknown as TownHook).mirror()?.agreements.value[0] ?? null);

test('a contract is offered, taken on, and taken back with undo', async ({ page }) => {
  test.setTimeout(600_000);
  await openTown(page, 'claimed', 'offer', 'stopped');
  await page.evaluate(() => (window.__qoti as unknown as TownHook).setLens('ledger'));
  await expect.poll(() => agreement(page)).toMatchObject({ status: 'offered' });
  const { id } = (await agreement(page))!;

  await page.evaluate(() => (window.__qoti as unknown as TownHook).openPanel('balances'));
  const row = page.getByTestId(`contract-${id}`);
  await expect(row).toBeVisible();
  await expect(page.getByTestId(`contract-holds-${id}`)).toBeVisible();
  await dayAndLamplight(page, 'contract-offer');

  await page.getByTestId(`contract-accept-${id}`).click();
  await expect.poll(() => agreement(page)).toMatchObject({ status: 'accepted', delivered: 0 });
  await expect(page.getByTestId(`contract-progress-${id}`)).toBeVisible();
  await townShot(page, 'contract-accepted');

  // Nothing has gone out yet, so undo puts the offer back on the table.
  await page.getByTestId('undo').click();
  await expect.poll(() => agreement(page)).toMatchObject({ status: 'offered' });
  await expect(page.getByTestId(`contract-accept-${id}`)).toBeVisible();

  // Turned down, the row keeps an undo of its own while the neighbor still waits.
  await page.getByTestId(`contract-decline-${id}`).click();
  await expect.poll(() => agreement(page)).toMatchObject({ status: 'declined' });
  await townShot(page, 'contract-declined');
  await page.getByTestId(`contract-undo-${id}`).click();
  await expect.poll(() => agreement(page)).toMatchObject({ status: 'offered' });
});
