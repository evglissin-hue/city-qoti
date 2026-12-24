import { expect, test } from '@playwright/test';
import { clickTile, DEBUG_QUERY, SHOTS_DIR, takeTool, waitLive } from './helpers';

// An open plan gets Edit: its items come back as ghosts, one more joins, Save changes sends plan.edit.
test('a plan can be edited in place', async ({ page }) => {
  test.setTimeout(660_000);
  await page.goto(`/${DEBUG_QUERY}`);
  await page.getByTestId('new-solo').click();
  await page.getByTestId('found-valley').click();
  await waitLive(page);
  await page.evaluate(() => window.__qoti.openPanel('plans')); // P4D: the Plans button left the bar
  await page.getByTestId('sketch-start').click();
  await takeTool(page, 'decor');
  await page.getByTestId('variant-bench').click();
  const spot = await page.evaluate(() => window.__qoti.findDecorSpot('bench'));
  expect(spot).not.toBeNull();
  await clickTile(page, spot!.tile);
  await page.getByTestId('sketch-review').click();
  await page.getByTestId('sketch-name').fill('A bench for two');
  await page.getByTestId('sketch-propose').click();
  const plan = page.locator('li.plan', { hasText: 'A bench for two' });
  await expect(plan).toContainText('a bench');

  await plan.getByRole('button', { name: 'Edit' }).click();
  await expect(page.getByTestId('edit-card')).toContainText('Editing A bench for two');
  await page.screenshot({ path: `${SHOTS_DIR}/plan-edit-start.png` });
  await clickTile(page, [spot!.tile[0] + 2, spot!.tile[1]]);
  await expect(page.getByTestId('edit-card').locator('li')).toHaveCount(2);
  await page.screenshot({ path: `${SHOTS_DIR}/plan-edit-added.png` });
  await page.evaluate(() => window.__qoti.openPanel('plans')); // P4D: the Plans button left the bar
  await page.getByTestId('edit-save').click();
  await expect(plan).toContainText('2 benches');
  await page.screenshot({ path: `${SHOTS_DIR}/plan-edit-saved.png` });
});
