import { expect, test } from '@playwright/test';
import { waitLive } from './helpers';

// P7F: walk with a villager. "Walk with them" on the resident card brings the camera down beside
// them (the strip says who), a key gives the player's view back exactly, the strip's × does too,
// and nothing is sent to the other seat on the way.

const QUERY = '?debug&clean&quality=low&noguide&fixture=grown';

interface View {
  x: number;
  z: number;
  yaw: number;
  pitch: number;
  distance: number;
}

interface Hooks {
  residentIds(): number[];
  mirror(): { residents: Map<number, { stage: string }> };
  select(sel: { kind: 'resident'; id: number } | null): void;
  renderer(): { rig: { saveView(): View; look: { distance: number } }; walking: { id: number } | null };
  lastSubmitAt(): number;
}

test('walk with a villager, then any key gives the view back', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto(`/${QUERY}`);
  await waitLive(page);
  const id = await page.evaluate(() => {
    const q = window.__qoti as unknown as Hooks;
    const m = q.mirror();
    return q.residentIds().find((r) => m.residents.get(r)?.stage === 'adult') ?? null;
  });
  expect(id).not.toBeNull();
  await page.evaluate((r) => (window.__qoti as unknown as Hooks).select({ kind: 'resident', id: r }), id!);
  const before = await page.evaluate(() => (window.__qoti as unknown as Hooks).renderer().rig.saveView());
  const sent = await page.evaluate(() => (window.__qoti as unknown as Hooks).lastSubmitAt());

  await page.getByTestId('walk').click();
  await expect(page.getByTestId('walk-strip')).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => (window.__qoti as unknown as Hooks).renderer().walking?.id ?? null))
    .toBe(id);
  // The camera comes down beside them (six tiles walking or at their door, seven and a half at a place).
  await expect
    .poll(() => page.evaluate(() => (window.__qoti as unknown as Hooks).renderer().rig.look.distance), {
      timeout: 60_000,
    })
    .toBeLessThan(8);

  // Any key: the view the player left, exactly, and the walk is over.
  await page.keyboard.press('x');
  await expect(page.getByTestId('walk-strip')).toBeHidden();
  const after = await page.evaluate(() => (window.__qoti as unknown as Hooks).renderer().rig.saveView());
  expect(after).toEqual(before);
  expect(await page.evaluate(() => (window.__qoti as unknown as Hooks).renderer().walking)).toBeNull();

  // Again, and the strip's × gives it back too.
  await page.getByTestId('walk').click();
  await expect(page.getByTestId('walk-strip')).toBeVisible();
  await page.getByTestId('walk-back').click();
  await expect(page.getByTestId('walk-strip')).toBeHidden();
  expect(await page.evaluate(() => (window.__qoti as unknown as Hooks).renderer().rig.saveView())).toEqual(
    before,
  );
  // Per seat: the walk sent nothing.
  expect(await page.evaluate(() => (window.__qoti as unknown as Hooks).lastSubmitAt())).toBe(sent);
});
