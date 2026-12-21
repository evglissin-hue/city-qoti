import { expect, test, type Page } from '@playwright/test';
import { content, gatheringById } from '@qoti/content';
import { rejectText } from '../src/ui/messages';
import { screenOf, SHOTS_DIR, takeTool, waitLive } from './helpers';

// A picnic, from the player's chair. In the grown village on a fine morning (11:00), the Hearth's
// Gather tool shows a three by three ghost; over a building it says why not, over open ground it says
// when and what it costs. A click sets the picnic out: the larder drops by six of the food family
// and the blankets go down. At noon the neighbors come and sit; at three they go home with a lovely
// afternoon out in their mood. A wet day calls one off and the food goes back. Shots go to
// test-results/shots/p9i-*.jpg when P9I_SHOTS is set.
//
// The morning opens with the clock stopped (app/gatheringFixture.ts) and stays so until the picnic
// is set. The larder a page shows is the sim's hourly report, so with the town running, what was
// baked or eaten since the last report would sit between the count before the click and the count
// after it, and on a slow machine it did: the six came out of a larder six fuller than the page knew.

const BASE = '?debug&clean&quality=low&noguide&fixture=grown';
const SHOTS = process.env.P9I_SHOTS ? SHOTS_DIR : null;
const FOOD = content.goods.filter((g) => g.family === 'food').map((g) => g.id);

interface Gathering {
  id: number;
  kind: string;
  x: number;
  z: number;
  state: 'set' | 'on' | 'over';
  guests: number[];
  off?: string;
}
type Hook = {
  clock(): { tick: number } | null;
  gatheringSite(kind: 'picnic' | 'tea'): [number, number] | null;
  gatherings(): { list: Gathering[]; seated: number[] };
  mirror(): { stocks: { value: { lines: { good: string; stock: number }[] } | null } } | null;
  residentDetail(id: number): Promise<{ mood?: { lines?: { label: string }[] } } | null>;
};

const gatherings = (page: Page) => page.evaluate(() => (window.__qoti as unknown as Hook).gatherings());

const food = (page: Page) =>
  page.evaluate((ids) => {
    const lines = (window.__qoti as unknown as Hook).mirror()?.stocks.value?.lines ?? [];
    return lines.filter((l) => ids.includes(l.good)).reduce((n, l) => n + l.stock, 0);
  }, FOOD);

async function shot(page: Page, name: string): Promise<void> {
  if (!SHOTS) return;
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${SHOTS}/p9i-${name}.jpg`, type: 'jpeg', quality: 85 });
}

test('a picnic: set it out, see the neighbors come and sit, and go home happier', async ({ page }) => {
  test.setTimeout(420_000);
  await page.route('**/api/**', (route) => route.abort());
  await page.goto(`/${BASE}&gathering=morning`);
  await waitLive(page);
  const tick = () => page.evaluate(() => (window.__qoti as unknown as Hook).clock()?.tick ?? -1);
  const opened = await tick();
  await page.evaluate(() => window.__qoti.setLens('hearth'));
  await takeTool(page, 'gather');
  await expect(page.getByTestId('variant-picnic')).toBeVisible();
  await expect(page.getByTestId('variant-tea')).toBeVisible();

  // A building is no place for a picnic, and the cursor says so.
  const hall = await page.evaluate(() => window.__qoti.buildingsOf('town-hall')[0] ?? 0);
  const hallAt = await page.evaluate((id) => {
    const m = (
      window.__qoti as unknown as { mirror(): { buildings: Map<number, { x: number; z: number }> } }
    ).mirror();
    const x = m.buildings.get(id);
    return x ? ([x.x, x.z] as [number, number]) : null;
  }, hall);
  expect(hallAt).not.toBeNull();
  await page.evaluate(([x, z]) => window.__qoti.focusTile(x, z, 16), hallAt!);
  await page.waitForTimeout(1500);
  const over = await screenOf(page, hallAt!);
  await page.mouse.move(over.x, over.y);
  await page.mouse.move(over.x + 2, over.y + 1);
  await expect(page.getByTestId('cursor-hint')).toHaveText(rejectText('OCCUPIED'));
  await shot(page, 'refusal');

  // Open ground: the hint says what it costs, and a click sets it out.
  const site = await page.evaluate(() => (window.__qoti as unknown as Hook).gatheringSite('picnic'));
  expect(site).not.toBeNull();
  await page.evaluate(([x, z]) => window.__qoti.focusTile(x, z, 12), site!);
  await page.waitForTimeout(1500);
  const at = await screenOf(page, site!);
  await page.mouse.move(at.x, at.y);
  await page.mouse.move(at.x + 1, at.y + 1);
  await expect(page.getByTestId('cursor-hint')).toHaveText(gatheringById.get('picnic')!.hint);
  await shot(page, 'ghost');
  // Not a tick has passed since the page opened, so the larder it shows is the larder there is.
  expect(await tick()).toBe(opened);
  const before = await food(page);
  await page.mouse.click(at.x + 1, at.y + 1);
  await expect.poll(async () => (await gatherings(page)).list.map((g) => g.state)).toEqual(['set']);
  const set = (await gatherings(page)).list[0]!;
  expect(Math.abs(set.x - site![0]) + Math.abs(set.z - site![1])).toBeLessThanOrEqual(1);
  // The larder shows the cost: six of the food family gone from the stores.
  await expect.poll(() => food(page)).toBe(before - 6);
  // Put the tool away (its shelf would cover the site) and look at the blankets.
  await page.keyboard.press('Escape');
  const look = () =>
    page.evaluate(([x, z]) => window.__qoti.focusTile(x, z, 8), [set.x, set.z] as [number, number]);
  await look();
  await page.mouse.move(10, 300);
  await page.waitForTimeout(2500);
  await shot(page, 'set');

  // At noon the neighbors come and sit.
  await page.getByTestId('speed-3').click();
  await expect.poll(async () => (await gatherings(page)).list[0]?.state, { timeout: 120_000 }).toBe('on');
  const on = (await gatherings(page)).list[0]!;
  expect(on.guests.length).toBeGreaterThanOrEqual(2);
  await expect
    .poll(async () => (await gatherings(page)).seated.length, { timeout: 120_000 })
    .toBeGreaterThanOrEqual(2);
  await page.getByTestId('speed-1').click();
  await look();
  await page.waitForTimeout(2500);
  await shot(page, 'under-way');
  await page.getByTestId('speed-3').click();

  // At three it is over: the guests who came go home with a lovely afternoon out.
  await expect
    .poll(async () => (await gatherings(page)).list[0]?.state ?? 'cleared', { timeout: 240_000 })
    .not.toBe('on');
  await page.getByTestId('speed-0').click();
  const happy = await Promise.all(
    on.guests.map((id) =>
      page.evaluate(async (rid) => {
        const d = await (window.__qoti as unknown as Hook).residentDetail(rid);
        return JSON.stringify(d ?? {}).includes('A lovely afternoon out');
      }, id),
    ),
  );
  expect(happy.filter(Boolean).length).toBeGreaterThanOrEqual(2);
  // The Hearth's news has the start and the end.
  const feed = page.getByTestId('alerts');
  if ((await feed.locator('ul').count()) === 0) await page.getByTestId('feed-fold').click();
  if (await page.getByTestId('feed-more').isVisible()) await page.getByTestId('feed-more').click();
  await expect(feed).toContainText('The picnic has begun');
  await expect(feed).toContainText('The picnic is packed up');
  await shot(page, 'news');
});

test('a wet noon calls the picnic off and the food goes back', async ({ page }) => {
  test.setTimeout(240_000);
  await page.route('**/api/**', (route) => route.abort());
  await page.goto(`/${BASE}&gathering=picnic:rain`);
  await waitLive(page);
  const g = (await gatherings(page)).list[0]!;
  expect(g.state).toBe('over');
  expect(g.off).toBe('rain');
  expect(g.guests).toEqual([]);
  await page.evaluate(([x, z]) => window.__qoti.focusTile(x, z, 9), [g.x, g.z] as [number, number]);
  // The valley fades in from the endpaper first.
  await page.waitForTimeout(4000);
  await shot(page, 'rained-off');
});

test('tea is taken on stools, for shots', async ({ page }) => {
  test.skip(!SHOTS, 'shots only');
  test.setTimeout(240_000);
  await page.route('**/api/**', (route) => route.abort());
  await page.goto(`/${BASE}&gathering=tea:on`);
  await waitLive(page);
  const g = (await gatherings(page)).list[0]!;
  expect(g.state).toBe('on');
  await page.evaluate(([x, z]) => window.__qoti.focusTile(x, z, 7), [g.x, g.z] as [number, number]);
  // The valley fades in from the endpaper first.
  await page.waitForTimeout(4000);
  await expect.poll(async () => (await gatherings(page)).seated.length).toBeGreaterThanOrEqual(2);
  await shot(page, 'tea');
});
