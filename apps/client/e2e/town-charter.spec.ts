import { expect, test } from '@playwright/test';
import { dayAndLamplight, openTown, townShot, type TownHook } from './town';

// The Town Charter from the player's chair, on the debug fixture (app/townFixture.ts). Posted: the
// board at the Town Hall carries the Town Charter and the Village chapter leads to it. Claimed: the
// board says the trial is a season off and the trial card tells of the gang at dusk, or of a muster
// on the Peaceful dial. Sealed: the Town chapter can be read again and the goal pill no longer asks
// for anything the Charter already gave.

const openPanel = (id: string) => (window.__qoti as unknown as TownHook).openPanel(id);

test('the Town Charter is on the board once the Village is sealed @smoke', async ({ page }) => {
  test.setTimeout(480_000);
  await openTown(page, 'posted', 'stopped');
  await page.evaluate(openPanel, 'charter');
  const board = page.getByTestId('charter-board');
  await expect(board).toBeVisible();
  await expect(board).toContainText('Town Charter');
  await expect(board).not.toContainText('later update');
  await expect(page.getByTestId('charter-chapters')).toContainText('Village');
  // What claiming it will ask: the gang at dusk, the season after.
  await expect(page.getByTestId('charter-trial-ahead')).toContainText(/dusk on day 5/i);
  await dayAndLamplight(page, 'charter-posted');

  // The Village chapter's last page leads here, not to "a later update".
  await page.getByTestId('charter-chapters').getByRole('button').first().click();
  const chapter = page.getByTestId('chapter');
  await expect(chapter).toBeVisible();
  await expect(page.getByTestId('chapter-next')).toContainText('Town Charter');
  await expect(page.getByTestId('chapter-next')).not.toContainText('later update');
  await townShot(page, 'chapter-village');
  await page.getByTestId('chapter-next-open').click();
  await expect(page.getByTestId('charter-board')).toBeVisible();
});

test('a claimed Town reads its trial: the gang at dusk, a season ahead', async ({ page }) => {
  test.setTimeout(480_000);
  await openTown(page, 'claimed', 'stopped');
  await page.evaluate(openPanel, 'charter');
  await expect(page.getByTestId('charter-trial')).toBeVisible();
  await townShot(page, 'charter-claimed');

  await page.evaluate(openPanel, 'trial');
  const when = page.getByTestId('trial-when');
  await expect(when).toBeVisible();
  await expect(when).toContainText(/day 5/i);
  await expect(page.getByTestId('trial-helps')).toBeVisible();
  // The rank says what the County is waiting for, and is the door to it.
  await expect(page.getByTestId('rank')).toHaveAttribute('title', /gang/i);
  await dayAndLamplight(page, 'trial-raid');
});

test('on the Peaceful dial the trial is a muster, and nobody comes to rob the town', async ({ page }) => {
  await openTown(page, 'claimed', 'peaceful', 'stopped');
  await page.evaluate(openPanel, 'trial');
  const card = page.getByTestId('trial-when');
  await expect(card).toBeVisible();
  await expect(page.getByTestId('trial')).toContainText(/no gang comes/i);
  await expect(page.getByTestId('trial')).toContainText(/a muster always holds/i);
  await townShot(page, 'trial-muster');
});

test('a sealed Town keeps its chapter on the board', async ({ page }) => {
  await openTown(page, 'sealed', 'stopped');
  // The era card is the first thing on screen; it closes to the valley.
  await page.getByTestId('era-card-close').click();
  await page.evaluate(openPanel, 'charter');
  const chapters = page.getByTestId('charter-chapters');
  await expect(chapters).toContainText('Town');
  await expect(page.getByTestId('era-opened')).toBeVisible();
  await townShot(page, 'charter-sealed');
});
