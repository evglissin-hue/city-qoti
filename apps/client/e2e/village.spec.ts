import { expect, test } from '@playwright/test';
import { clickTile, counts, DEBUG_QUERY, dragTiles, openBook, takeTool, waitLive } from './helpers';

// C4F: the village UI against a live village (the sim's village fixture), and plans
// round-tripping between two browsers.

const VILLAGE_QUERY = '?debug&quality=low&fixture=village';

interface VillageHook {
  setLens(lens: string): void;
  select(sel: { kind: string; id: number } | null): void;
  residentIds(): number[];
  zoneAt(x: number, z: number): number;
  plans(): { id: number; name: string; status: string; comments: { text: string }[]; seenBy: number[] }[];
  requests(): { id: number; from: number; status: string; text: string }[];
  look(x: number, z: number, distance: number): void;
}

test('every village panel opens and works against a live village', async ({ page }) => {
  test.setTimeout(240_000);
  await page.route('**/api/**', (route) => route.abort());
  await page.goto(`/${VILLAGE_QUERY}`);
  await waitLive(page);
  await expect(page.getByTestId('rank')).toContainText('Village');
  await expect(page.getByTestId('minimap')).toBeVisible();

  // Ledger books.
  await page.getByTestId('lens-ledger').click();
  // R1C: the Balances book replaced Market and Trade. The fixture's bakery is a workshop business
  // keeping the baker's trade, so the Food row says who makes bread.
  await openBook(page, 'balances');
  await page.getByTestId('balances-families').click();
  await page.getByTestId('balance-row-food').getByRole('button').first().click();
  await expect(page.getByTestId('makers-food')).toContainText('baker');
  await page.getByTestId('flavor-bread').click();
  await expect(page.getByTestId('good-card')).toContainText('Households wanted');
  await page.getByTestId('balances-neighbors').click();
  await expect(page.getByTestId('neighbor-millhaven')).toContainText('Millhaven');
  await expect(page.getByTestId('trade-ledger')).toBeVisible();
  await openBook(page, 'purse');
  await page.getByTestId('purse-taxes').click();
  await page.getByTestId('wage-110').click();
  await expect(page.getByTestId('wage-110')).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('purse-loans').click();
  await expect(page.getByTestId('credit')).toBeVisible();
  await openBook(page, 'notebook');
  await expect(page.getByTestId('idea-cobbles')).toHaveClass(/unlocked/);
  await page.keyboard.press('Escape');

  // Zoning along lane A paints the zone layer and sketches lots while dragging.
  await page.evaluate(() => (window.__qoti as unknown as VillageHook).look(46, 53, 22));
  await page.getByTestId('tool-building').click();
  await page.getByTestId('variant-homes-medium').click();
  await dragTiles(page, [42, 51], [47, 53]);
  await expect
    .poll(() => page.evaluate(() => (window.__qoti as unknown as VillageHook).zoneAt(44, 52)))
    .toBe(2);
  await page.keyboard.press('Escape');

  // Hearth: the letters book, a resident, the Charter board from the pennant.
  await page.getByTestId('lens-hearth').click();
  await openBook(page, 'letters');
  await expect(page.getByTestId('letters')).toBeVisible();
  await page.keyboard.press('Escape');
  const someone = await page.evaluate(() => window.__qoti.residentIds()[0]!);
  await page.evaluate((id) => window.__qoti.select({ kind: 'resident', id }), someone);
  await expect(page.getByTestId('resident-inspector')).toBeVisible();
  await page.evaluate(() => window.__qoti.select(null));
  await page.getByTestId('rank').click();
  await expect(page.getByTestId('charter-board')).toBeVisible();
  await page.keyboard.press('Escape');

  // The fixture's open plan: approve it and the bench gets built.
  const decor = (await counts(page)).decor;
  await page.evaluate(() => window.__qoti.openPanel('plans')); // P4D: the Plans button left the bar
  const plan = (await page.evaluate(() => (window.__qoti as unknown as VillageHook).plans()))[0]!;
  await expect(page.getByTestId(`plan-${plan.id}`)).toContainText(plan.name);
  await page.getByTestId(`plan-approve-${plan.id}`).click();
  await expect.poll(async () => (await counts(page)).decor).toBe(decor + 1);

  // The townsfolk open from the population chip, and a row finds its resident.
  await page.keyboard.press('Escape');
  await page.getByTestId('menu-open').click();
  await page.getByTestId('population').click();
  await expect(page.getByTestId('people')).toContainText('residents');
  await page.locator('[data-testid^="person-"]').first().click();
  await expect(page.getByTestId('resident-inspector')).toBeVisible();
});

test('plans round trip between two browsers', async ({ browser }) => {
  test.setTimeout(420_000);
  const contextA = await browser.newContext();
  const a = await contextA.newPage();
  await a.goto(`/${DEBUG_QUERY}`);
  await a.getByTestId('new-online').click();
  await a.getByTestId('found-valley').click();
  await waitLive(a);
  const link = await a.getByTestId('invite-link').inputValue();
  await a.getByRole('button', { name: 'Done' }).click();

  const contextB = await browser.newContext();
  const b = await contextB.newPage();
  const invite = new URL(link);
  invite.search = DEBUG_QUERY;
  await b.goto(invite.toString());
  await b.getByTestId('join').click();
  // Two seats on SwiftShader share a few cores; joining and catching up can take a while.
  await b.waitForFunction(() => window.__qoti?.status() === 'live', null, { timeout: 180_000 });

  // A sketches a bench with the ordinary decor tool and proposes it.
  // P4D: the Plans button left the bar; the book opens from the feed's plan line (here, the debug hook).
  await a.evaluate(() => window.__qoti.openPanel('plans'));
  await a.getByTestId('sketch-start').click();
  await takeTool(a, 'decor');
  await a.getByTestId('variant-bench').click();
  const spot = await a.evaluate(() => window.__qoti.findDecorSpot('bench'));
  expect(spot).not.toBeNull();
  await clickTile(a, spot!.tile);
  await expect(a.getByTestId('sketch-bar')).toContainText('a bench');
  expect((await counts(a)).decor).toBe(0);
  await a.getByTestId('sketch-review').click();
  await a.getByTestId('sketch-name').fill('A bench for two');
  await a.getByTestId('sketch-propose').click();

  // B sees it as new, says something, and A reads it.
  const plans = () => b.evaluate(() => (window.__qoti as unknown as VillageHook).plans());
  await expect.poll(async () => (await plans()).length).toBe(1);
  const id = (await plans())[0]!.id;
  await b.evaluate(() => window.__qoti.openPanel('plans'));
  await expect(b.getByTestId(`plan-${id}`)).toContainText('A bench for two');
  await expect(b.getByTestId(`plan-${id}`)).toContainText('a bench');
  await b.getByTestId(`plan-comment-${id}`).fill('Lovely. Facing the river?');
  await b.getByTestId(`plan-say-${id}`).click();
  await expect(a.getByTestId(`plan-${id}`)).toContainText('Lovely. Facing the river?');
  // B opened it, so A no longer sees "not yet seen".
  await expect(a.getByTestId(`plan-unseen-${id}`)).toHaveCount(0);

  // B approves: the bench is built for both.
  await b.getByTestId(`plan-approve-${id}`).click();
  await expect.poll(async () => (await counts(a)).decor).toBe(1);
  await expect.poll(async () => (await counts(b)).decor).toBe(1);

  await contextA.close();
  await contextB.close();
});
