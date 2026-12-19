import { expect, test } from '@playwright/test';
import { waitLive } from './helpers';

// P7B: the Charter's day in the town. A claim (forced in this client's view, as the sim's `rank-up`
// Chronicle entry would make it) turns the village out at the town hall with bunting on the streets;
// the card offers "Go and look", which glides the camera to the gathering and closes the card.
test('the proclamation gathers the village and the card goes to look', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?debug&quality=low&fixture=village');
  await waitLive(page);
  const plan = await page.evaluate(() => {
    const q = window.__qoti as unknown as {
      proclaim(ago: number): { at: [number, number, number]; folk: number[]; spans: number } | null;
    };
    return q.proclaim(0);
  });
  expect(plan, 'the village has a town hall to gather at').not.toBeNull();
  expect(plan!.folk.length).toBeGreaterThan(3);
  expect(plan!.spans).toBeGreaterThan(0);

  await page.evaluate(() => (window.__qoti as unknown as { rankUp(r: string): void }).rankUp('village'));
  await expect(page.getByTestId('rank-up')).toBeVisible();
  const look = page.getByTestId('rank-up-look');
  await expect(look).toHaveText('Go and look');
  await look.click();
  await expect(page.getByTestId('rank-up')).toBeHidden();
  const [x, z] = plan!.at;
  await expect
    .poll(async () => {
      const l = await page.evaluate(
        () =>
          (window.__qoti as unknown as { renderer(): { rig: { look: { x: number; z: number } } } }).renderer()
            .rig.look,
      );
      return Math.hypot(l.x - x, l.z - z);
    })
    .toBeLessThan(1.5);
  expect(errors).toEqual([]);
});
