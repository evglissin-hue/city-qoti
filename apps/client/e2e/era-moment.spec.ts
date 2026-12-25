import { expect, test, type Page } from '@playwright/test';
import { waitLive } from './helpers';
import { dayAndLamplight, openTown, townQuery, townShot, type TownHook } from './town';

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

test('two seats each see the title card once, the one who joins later too', async ({ browser }) => {
  // Two grown Towns drawn in software at once: on a two-core runner the second seat alone takes
  // minutes to come up beside the first.
  test.setTimeout(1_080_000);
  const card = (p: Page) => p.getByTestId('era-card');
  const live = (p: Page) =>
    p.waitForFunction(() => window.__qoti?.status() === 'live', null, { timeout: 360_000 });
  const first = await browser.newContext({ viewport: { width: 1250, height: 800 } });
  const a = await first.newPage();
  await a.goto(townQuery('sealed', 'stopped'));
  await waitLive(a);
  await expect(card(a)).toBeVisible({ timeout: 30_000 });
  await a.getByTestId('era-card-close').click();
  await expect(card(a)).toBeHidden();

  // The valley moves online and a partner joins it, days after the age began.
  await a.getByTestId('menu-open').click();
  await a.getByTestId('settings-open').click();
  await a.getByTestId('move-online').click();
  await a.getByTestId('move-online-yes').click();
  await expect(a.getByTestId('invite-link')).toHaveValue(/#v=[0-9a-f]{32}&s=1&k=[0-9a-f]{32}$/, {
    timeout: 120_000,
  });
  await waitLive(a);
  const link = await a.getByTestId('invite-link').inputValue();
  await a.getByRole('button', { name: 'Done', exact: true }).click();

  const context = await browser.newContext({ viewport: { width: 1250, height: 800 } });
  const b = await context.newPage();
  const invite = new URL(link);
  invite.search = '?debug&clean&quality=low&noguide';
  await b.goto(invite.toString());
  await b.getByTestId('join').click();
  await live(b);
  await expect(card(b)).toBeVisible({ timeout: 60_000 });
  await expect(b.getByTestId('era-title')).toContainText('Age of Steam');
  await townShot(b, 'era-card-second-seat');
  // Each seat dismisses its own: the first seat's desk stays clear while the second reads.
  await expect(card(a)).toBeHidden();
  await b.getByTestId('era-card-close').click();
  await expect(card(b)).toBeHidden();

  // Seen once: the second seat comes back to the valley and is not told again.
  await b.reload();
  await live(b);
  await b.waitForTimeout(4000);
  await expect(card(b)).toBeHidden();
  await a.waitForTimeout(500);
  await expect(card(a)).toBeHidden();
  // Two live valleys left open would keep drawing under every test after this one.
  await context.close();
  await first.close();
});
