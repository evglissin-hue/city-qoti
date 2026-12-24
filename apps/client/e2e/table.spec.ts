import { expect, test, type Page } from '@playwright/test';
import { openFeed, SHOTS_DIR, waitLive } from './helpers';

// The card on the table, played on the real sim: it is dealt to a village the moment a seat sits down,
// a line lights its ground, "not tonight" puts one away, doing what a line asks stamps it on the spot
// with the clock stopped, and it turns over to the feed and back, by mouse and by key.
const QUERY = '?debug&clean&quality=low&noguide&fixture=village';

interface Line {
  key: string;
  lane: string;
  text: string;
  done?: number;
  by?: number[];
  ref?: { kind: string; tool?: string; variant?: string };
}

type Hook = {
  mirror(): { table: { value: { day: number; clear: boolean; lines: Line[] } | null } };
  findRoadSpot(def: string): { x: number; z: number; rot: number } | null;
};

const table = (page: Page) =>
  page.evaluate(
    () => (window.__qoti as unknown as Hook).mirror().table.value ?? { day: -1, clear: false, lines: [] },
  );

async function sitDown(page: Page, width = 1280, height = 720) {
  await page.setViewportSize({ width, height });
  await page.goto(`/${QUERY}`);
  await waitLive(page);
  await page.getByTestId('speed-0').click();
  await expect.poll(async () => (await table(page)).lines.length, { timeout: 60_000 }).toBeGreaterThan(0);
  await expect(page.getByTestId('table-card')).toBeVisible();
}

test('the card is dealt, set aside, stamped and turned over', { tag: '@smoke' }, async ({ page }) => {
  test.setTimeout(300_000);
  await sitDown(page);

  // One line a lane at the most, each a sentence with what would do it under it.
  const dealt = (await table(page)).lines;
  expect(new Set(dealt.map((l) => l.lane)).size).toBe(dealt.length);
  for (const l of dealt) {
    const line = page.getByTestId(`card-line-${l.lane}`);
    await expect(line).toHaveAttribute('data-key', l.key);
    await expect(line).toContainText(l.text);
  }
  await page.screenshot({ path: `${SHOTS_DIR}/table-dealt.png`, animations: 'disabled' });

  // Not tonight: the corner folds, and that line is gone for good (another may turn up in its lane).
  const away = dealt.find((l) => l.ref?.tool !== 'building') ?? dealt[0]!;
  await page.getByTestId(`card-line-${away.lane}`).hover();
  await page.getByTestId(`card-aside-${away.lane}`).click();
  await expect.poll(async () => (await table(page)).lines.map((l) => l.key)).not.toContain(away.key);
  await expect(page.locator(`[data-key="${away.key}"]`)).toHaveCount(0);

  // A line that wants a building there is room for: the building goes up and the stamp comes down, clock
  // stopped or not.
  const wanted = (await table(page)).lines.filter((l) => l.ref?.tool === 'building');
  const spots = await page.evaluate(
    (defs) => defs.map((d) => (window.__qoti as unknown as Hook).findRoadSpot(d)),
    wanted.map((l) => l.ref!.variant!),
  );
  const at = spots.findIndex((s) => s !== null);
  expect(at, 'the village fixture is asked for a building by a road (a tavern, as it stands)').not.toBe(-1);
  const wants = wanted[at]!;
  await page.evaluate(
    ([def, spot]) => window.__qoti.submit({ t: 'build.place', def, x: spot.x, z: spot.z, rot: spot.rot }),
    [wants.ref!.variant!, spots[at]!] as const,
  );
  const stamped = page.locator(`[data-key="${wants.key}"]`);
  await expect(stamped).toHaveAttribute('data-done', 'true');
  await expect(stamped.locator('.card-stamp')).toBeVisible();
  const line = (await table(page)).lines.find((l) => l.key === wants.key)!;
  expect(line.by).toEqual([0]);
  await page.screenshot({ path: `${SHOTS_DIR}/table-stamped.png`, animations: 'disabled' });

  // Over it goes: the feed is on its back, and its own corner brings the face round again.
  const feed = await openFeed(page);
  await expect(feed).toContainText('Wanted in the lanes');
  await page.screenshot({ path: `${SHOTS_DIR}/table-back.png`, animations: 'disabled' });
  await page.getByTestId('feed-fold').click();
  await expect(feed).toHaveCount(0);
  // (A tavern is also work for idle hands: when that stamps the last line there is, the card has cleared.)
  const clear = (await table(page)).clear;
  await expect(clear ? page.locator('[data-testid="table-card"][data-face="clear"]') : stamped).toBeVisible();
});

test('the card is taken up, walked and turned by key', async ({ page }) => {
  test.setTimeout(240_000);
  await sitDown(page);
  const on = () => page.evaluate(() => document.activeElement?.getAttribute('data-testid') ?? '');
  await page.keyboard.press('t');
  await expect.poll(on).toMatch(/^card-ask-/);
  await page.keyboard.press('ArrowDown');
  await expect.poll(on).toMatch(/^card-aside-/);
  await page.keyboard.press('t');
  await expect(page.getByTestId('alerts')).toBeVisible();
  await page.keyboard.press('t');
  await expect(page.getByTestId('alerts')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect.poll(on).not.toMatch(/^card-/);
});

test('the card gives the corner up to a tray and a book, and takes it back', async ({ page }) => {
  test.setTimeout(240_000);
  await sitDown(page);
  const card = page.getByTestId('table-card');
  const clear = async (what: string) => {
    const a = (await page.getByTestId('table-corner').boundingBox())!;
    const b = (await page.locator(what).first().boundingBox())!;
    expect(
      a.x + a.width <= b.x + 1 ||
        b.x + b.width <= a.x + 1 ||
        a.y + a.height <= b.y + 1 ||
        b.y + b.height <= a.y + 1,
      `the card and ${what} share the screen`,
    ).toBe(true);
  };
  await clear('.toolbar-row');
  await page.getByTestId('tool-building').click();
  await expect(card).toHaveAttribute('data-face', 'strip');
  await clear('.picker');
  await clear('.toolbar-row');
  await page.keyboard.press('Escape');
  await expect(card).toHaveAttribute('data-face', 'asks');
  await page.evaluate(() => window.__qoti.openPanel('chronicle'));
  await expect(card).toHaveAttribute('data-face', 'strip');
  await clear('.book-slot');
  await page.evaluate(() => window.__qoti.openPanel(null));
  await expect(card).toHaveAttribute('data-face', 'asks');
});
