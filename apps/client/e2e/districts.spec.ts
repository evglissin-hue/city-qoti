import { expect, test, type Page } from '@playwright/test';
import { takeTool } from './helpers';
import { dayAndLamplight, openTown, townShot, type TownHook } from './town';

// Districts from the player's chair: the Ledger's brush draws one beside the Town Hall, the shelf
// shows its chip, the Districts book sets its policy (the Ledger's) and its style (the Hearth's)
// and starts a restyle of what stands, and undo walks every step back to a valley with no district.

const districts = (page: Page) =>
  page.evaluate(() => (window.__qoti as unknown as TownHook).mirror()?.districts.value ?? []);

async function drawByTheHall(page: Page): Promise<void> {
  const hall = await page.evaluate(() => {
    const q = window.__qoti as unknown as TownHook;
    const b = q.mirror()!.buildings.get(q.buildingsOf('town-hall')[0]!)!;
    q.focusTile(b.x, b.z, 18);
    return [b.x, b.z] as [number, number];
  });
  await page.waitForTimeout(1500);
  const at = (dx: number, dz: number) =>
    page.evaluate(
      ([x, z]) => (window.__qoti as unknown as TownHook).screenOf(x!, z!)!,
      [hall[0] + dx, hall[1] + dz],
    );
  const a = await at(-3, -3);
  const b = await at(3, 3);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 });
  await page.mouse.move(b.x, b.y, { steps: 4 });
  await page.mouse.up();
}

test('a district is drawn, given a policy, a style and a restyle, and undone step by step', async ({
  page,
}) => {
  // Five commands and five undos on a grown Town, each waited for on screen: four and a half
  // minutes on a two-core runner.
  test.setTimeout(720_000);
  await openTown(page, 'claimed', 'stopped');
  await page.evaluate(() => (window.__qoti as unknown as TownHook).setLens('ledger'));
  await takeTool(page, 'district');
  await expect(page.getByTestId('district-shelf')).toBeVisible();
  await drawByTheHall(page);
  await expect.poll(async () => (await districts(page)).length).toBe(1);
  const d = (await districts(page))[0]!;
  expect(d.tiles).toBeGreaterThan(0);
  await expect(page.getByTestId(`district-chip-${d.id}`)).toBeVisible();
  await dayAndLamplight(page, 'district-brush');

  await page.keyboard.press('Escape');
  await page.evaluate(() => (window.__qoti as unknown as TownHook).openPanel('districts'));
  await expect(page.getByTestId(`district-${d.id}`)).toBeVisible();
  await page.getByTestId(`district-policy-${d.id}-market`).click();
  await expect.poll(async () => (await districts(page))[0]?.policy).toBe('market');
  const style = page.locator(`[data-testid^="district-style-${d.id}-"]:not([data-testid$="-none"])`).first();
  await style.click();
  await expect.poll(async () => (await districts(page))[0]?.style ?? null).not.toBeNull();
  await dayAndLamplight(page, 'districts-book');
  await page.evaluate(() => (window.__qoti as unknown as TownHook).setLens('hearth'));
  await townShot(page, 'districts-book-hearth');

  // A restyle of what stands is started from the book, and reads as under way.
  await page.evaluate(() => (window.__qoti as unknown as TownHook).setLens('ledger'));
  await page.getByTestId(`district-restyle-go-${d.id}`).click();
  await expect.poll(async () => (await districts(page))[0]?.restyle ?? null).not.toBeNull();
  await expect(
    page.getByTestId(`district-restyle-${d.id}`).or(page.getByTestId(`district-restyle-done-${d.id}`)),
  ).toBeVisible();
  await townShot(page, 'districts-restyle');

  // Undo: the restyle, the style, the policy, then the district itself.
  await page.keyboard.press('Escape');
  await page.getByTestId('undo').click();
  await expect.poll(async () => (await districts(page))[0]?.restyle ?? null).toBeNull();
  await page.getByTestId('undo').click();
  await expect.poll(async () => (await districts(page))[0]?.style ?? null).toBeNull();
  await page.getByTestId('undo').click();
  await expect.poll(async () => (await districts(page))[0]?.policy ?? null).toBeNull();
  await page.getByTestId('undo').click();
  await expect.poll(async () => (await districts(page)).length).toBe(0);
});

test('before a Town nobody is handed the district brush', async ({ page }) => {
  await openTown(page, 'posted', 'stopped');
  await page.evaluate(() => (window.__qoti as unknown as TownHook).setLens('ledger'));
  await expect(page.getByTestId('tool-district')).toHaveCount(0);
});
