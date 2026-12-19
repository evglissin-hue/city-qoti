// P7J: the County Show in the game. The judge is staged today on the grown valley (debug hook) as a
// figure of its own, and the results card opens with eight classes, the judge's notes and the
// County's letter, and closes.
import { expect, test } from '@playwright/test';
import { waitLive } from './helpers';

test('the judge walks and the results card reads and closes', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/?debug&fixture=grown&clean&noguide&quality=low');
  await waitLive(page);
  const plan = await page.evaluate(() =>
    (
      window as unknown as { __qoti: { judge(h: number): Promise<{ stops: { kind: string }[] } | null> } }
    ).__qoti.judge(18),
  );
  expect(plan).not.toBeNull();
  expect(plan!.stops[plan!.stops.length - 1]!.kind).toBe('hall');
  await page.evaluate(() =>
    (window as unknown as { __qoti: { showCard(): Promise<void> } }).__qoti.showCard(),
  );
  const card = page.getByTestId('show-results');
  await expect(card).toBeVisible();
  await expect(card.locator('.show-class')).toHaveCount(8);
  await expect(page.getByTestId('show-letter')).toContainText('Hester Plumtree');
  await page.getByTestId('show-results-close').click();
  await expect(card).toHaveCount(0);
});
