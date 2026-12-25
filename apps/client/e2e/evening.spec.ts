import { expect, test, type Page } from '@playwright/test';
import { openFeed, SHOTS_DIR, takeTool, waitLive } from './helpers';

// A Village evening with places, read from the screen alone. The evening round's sim is still
// stand-ins, so `&evening` lays the mock evening over the village fixture: places at the
// wells and stalls, gaps (two open, one closed today by Bo), named streets, footfall and the edition.
// At 1250 x 800 (the owner's laptop window), by day and by lamplight.
const SHOTS = SHOTS_DIR;
const QUERY = '?debug&clean&quality=low&noguide&fixture=village&mock&evening';
const N = 192;

async function shot(page: Page, name: string) {
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/r2d-${name}.png`, animations: 'disabled' });
}

async function open(page: Page) {
  await page.setViewportSize({ width: 1250, height: 800 });
  await page.goto(`/${QUERY}`);
  await waitLive(page);
  // The mocks land once the valley is up, after the sim's own (empty, draw 0) places are already
  // in the Mirror, so `places().length > 0` is true too early on a slow host (a starved headless
  // Chromium laid them 35 s late). Wait for the mock's own mark: a place with a draw.
  await page.waitForFunction(() => window.__qoti.places().some((q) => q.draw > 0));
}

/**
 * The well or stall nearest the start, and a tile of its place beside the building (not under it).
 * On real data a host's tiles include its own footprint, so the tile is neither road nor
 * building, and the one nearest the camera (the largest z), so the building's model cannot hide it.
 * By day a busker may play there, and a click on a resident opens theirs, so a tile out of the
 * players' way is taken first.
 */
async function aPlace(page: Page) {
  return page.evaluate((n) => {
    const p = window.__qoti.places().find((q) => q.source === 'host')!;
    const free = p.tiles.filter((t) => {
      const x = t % n;
      const z = Math.floor(t / n);
      return window.__qoti.roadAt(x, z) === 0 && window.__qoti.occupantAt(x, z) === 0;
    });
    // P7C's hook (beyond the typed ones): who is out playing now, where.
    const hook = window.__qoti as unknown as { musicians(): { x: number; z: number }[] };
    const players = hook.musicians();
    const clear = free.filter((t) =>
      players.every((b) => Math.hypot((t % n) + 0.5 - b.x, Math.floor(t / n) + 0.5 - b.z) > 1.5),
    );
    const tile = clear.sort((a, b) => b - a)[0] ?? free.sort((a, b) => b - a)[0] ?? p.tile;
    return { id: p.id, name: p.name, x: tile % n, z: Math.floor(tile / n) };
  }, N);
}

test('each player can say what the other did for theirs today', async ({ page }) => {
  test.setTimeout(480_000);
  await open(page);

  for (const [light, hour] of [
    ['day', 13],
    ['lamp', 22],
  ] as const) {
    await page.evaluate((h) => window.__qoti.setHour(h), hour);

    // The Hearth: its strip says how evenings are going; the back of the card carries the gaps and a
    // closed one, and while it is up every open gap has its pin on the ground.
    await page.getByTestId('lens-hearth').click();
    await expect(page.getByTestId('hearth-strip')).toBeVisible();
    await expect(page.getByTestId('hearth-evenings')).toContainText('27 of 40 out');
    const feed = await openFeed(page);
    await expect(feed).toContainText('2 gaps this evening');
    // A closed gap is news, not a want: it waits under the wants, one click down.
    const more = page.getByTestId('feed-more');
    if ((await more.isVisible()) && (await more.getAttribute('aria-expanded')) === 'false')
      await more.click();
    await expect(feed).toContainText('Closed by Bo');
    await expect(page.getByTestId('gap-tags')).toBeVisible();
    await shot(page, `hearth-${light}`);

    // The two inks: Town in the Hearth's View list stays on across the lens switch.
    await page.getByTestId('overlays').click();
    await page.getByTestId('overlay-town').click();
    await shot(page, `town-hearth-${light}`);
    await page.getByTestId('lens-ledger').click();
    await expect(page.getByTestId('overlays')).toContainText('Town');
    // The evening's gaps are one line; their words are the tooltip and the pins' hover.
    await expect(page.getByTestId('alerts')).toContainText('2 gaps this evening');
    await shot(page, `town-ledger-${light}`);
    await page.getByTestId('overlays').click();
    await page.getByTestId('overlay-town').click();
    await page.getByTestId('lens-hearth').click();
  }
  await page.evaluate(() => window.__qoti.setHour(13));

  // The edition: the day across both lanes, each seat credited by name.
  expect(await page.evaluate(() => window.__qoti.edition())).toBe(true);
  const edition = page.getByTestId('edition');
  await expect(edition).toBeVisible();
  await expect(edition).toContainText('Bo');
  await expect(edition).toContainText('Ada');
  await shot(page, 'edition-day');
  await page.evaluate(() => window.__qoti.setHour(22));
  await shot(page, 'edition-lamp');
  await page.getByTestId('edition-close').click();
  await expect(edition).toBeHidden();
  await page.evaluate(() => window.__qoti.setHour(13));
});

test('a click on a place opens its card; a resident shows their day', async ({ page }) => {
  test.setTimeout(240_000);
  await open(page);
  await page.evaluate(() => window.__qoti.setHour(13));
  const place = await aPlace(page);
  await page.evaluate(([x, z]) => window.__qoti.focusTile(x, z, 12), [place.x, place.z] as const);
  await page.waitForTimeout(800);
  const at = await page.evaluate(([x, z]) => window.__qoti.screenOf(x, z), [place.x, place.z] as const);
  expect(at).not.toBeNull();
  await page.mouse.click(at!.x, at!.y);
  const card = page.getByTestId('place-card');
  await expect(card).toBeVisible();
  await expect(card).toContainText(/its draw/i);
  await expect(page.getByTestId('place-draw-sum')).toContainText('=');
  await shot(page, 'place-card-day');
  await page.evaluate(() => window.__qoti.setHour(22));
  await shot(page, 'place-card-lamp');
  await page.keyboard.press('Escape');

  const id = await page.evaluate(() => window.__qoti.residentIds()[0]!);
  await page.evaluate((r) => window.__qoti.select({ kind: 'resident', id: r }), id);
  await expect(page.getByTestId('resident-day')).toBeVisible();
  await expect(page.getByTestId('day-words')).toContainText('Evenings:');
  await shot(page, 'day-lamp');
  await page.evaluate(() => window.__qoti.setHour(13));
  await shot(page, 'day-day');
});

test('the evening street brush marks a stretch, and undo clears it', async ({ page }) => {
  test.setTimeout(180_000);
  await open(page);
  await page.getByTestId('lens-ledger').click();
  // A straight stretch of five road tiles the town already has, near the start.
  const run = await page.evaluate((n) => {
    for (let z = 40; z < n - 40; z++)
      for (let x = 30; x < n - 40; x++) {
        let k = 0;
        while (k < 5 && window.__qoti.roadAt(x + k, z) > 0) k++;
        if (k === 5) return { from: [x, z] as [number, number], to: [x + 4, z] as [number, number] };
      }
    return null;
  }, N);
  expect(run).not.toBeNull();
  const { from, to } = run!;
  await page.evaluate(([x, z]) => window.__qoti.focusTile(x, z, 14), from);
  await page.waitForTimeout(800);
  await takeTool(page, 'evening');
  const a = await page.evaluate(([x, z]) => window.__qoti.screenOf(x, z), from);
  const b = await page.evaluate(([x, z]) => window.__qoti.screenOf(x, z), to);
  await page.mouse.move(a!.x, a!.y);
  await page.mouse.down();
  await page.mouse.move(b!.x, b!.y, { steps: 8 });
  await shot(page, 'brush');
  await page.mouse.up();
  await expect.poll(() => page.evaluate(([x, z]) => window.__qoti.eveningAt(x, z), from)).toBe(true);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+z');
  await expect.poll(() => page.evaluate(([x, z]) => window.__qoti.eveningAt(x, z), from)).toBe(false);
});

test('the Hearth strip keeps to the bar at laptop widths', async ({ page }) => {
  test.setTimeout(180_000);
  await open(page);
  for (const width of [1250, 1280, 1366, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    for (const lens of ['hearth', 'ledger'] as const) {
      await page.getByTestId(`lens-${lens}`).click();
      const strip = page.getByTestId(`${lens}-strip`);
      await expect(strip).toBeVisible();
      const over = await strip.evaluate((el) => {
        const box = el.getBoundingClientRect();
        const bar = el.closest('.topbar')?.getBoundingClientRect() ?? box;
        const kids = [...el.querySelectorAll('*')].map((c) => c.getBoundingClientRect());
        return (
          box.right > window.innerWidth ||
          kids.some((k) => k.width > 0 && (k.right > bar.right + 1 || k.bottom > bar.bottom + 1))
        );
      });
      expect(over, `${lens} strip overflows at ${width}px`).toBe(false);
    }
  }
});
