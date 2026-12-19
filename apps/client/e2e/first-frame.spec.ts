import { expect, test, type Page } from '@playwright/test';
import { GUIDE_QUERY } from './helpers';
import { GUIDE_SEED } from './seeds';

// The first frame of a new valley: the welcome letter stands to the left and the camera puts the
// hamlet it describes (the hall, the storehouse, the cottages) in the room beside it, at the two
// common laptop sizes. Starting the day gives the town back the middle of the screen.

interface Spot {
  def: string;
  x: number;
  y: number;
}

/** Each building's screen point (its tile), or null off screen. */
const spots = (page: Page) =>
  page.evaluate(() => {
    const hook = window.__qoti as unknown as {
      mirror(): { buildings: Map<number, { def: string; x: number; z: number }> } | null;
    };
    const out: { def: string; x: number; y: number }[] = [];
    for (const b of hook.mirror()?.buildings.values() ?? []) {
      const p = window.__qoti.screenOf(b.x, b.z);
      out.push({ def: b.def, x: p?.x ?? -1, y: p?.y ?? -1 });
    }
    return out;
  });

test.afterEach(async ({ browser }) => {
  for (const c of browser.contexts()) await c.close();
});

for (const [width, height] of [
  [1440, 900],
  [1280, 800],
] as const) {
  test(`the welcome stands beside the town at ${width}x${height}`, async ({ browser }) => {
    test.setTimeout(240_000);
    const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
    await page.goto(`/${GUIDE_QUERY}`);
    await page.getByTestId('new-solo').click();
    await page.locator('details.tf-more-options').evaluate((d) => ((d as HTMLDetailsElement).open = true));
    await page.getByTestId('seed').fill(GUIDE_SEED);
    await page.getByTestId('found-valley').click();

    const letter = page.getByTestId('guide-letter');
    await expect(letter).toBeVisible({ timeout: 120_000 });
    await expect(letter).toHaveAttribute('data-step', 'welcome');
    const box = (await letter.boundingBox())!;
    const plain = (s: Spot) => s.x > box.x + box.width && s.x < width && s.y > 0 && s.y < height;

    // Every building of the hamlet, the hall first among them, stands in the open right of the letter.
    await expect
      .poll(async () => (await spots(page)).filter((s) => !plain(s)).map((s) => s.def), { timeout: 20_000 })
      .toEqual([]);
    const hamlet = await spots(page);
    expect(hamlet.map((s) => s.def)).toContain('town-hall');

    // Starting the day: the letter goes and the town glides back to the middle of the view.
    await page.getByTestId('guide-letter-close').click();
    await expect(letter).toBeHidden();
    await expect
      .poll(
        async () => {
          const hall = (await spots(page)).find((s) => s.def === 'town-hall')!;
          return Math.abs(hall.x - width / 2) < width * 0.12;
        },
        { timeout: 30_000 },
      )
      .toBe(true);
  });
}
