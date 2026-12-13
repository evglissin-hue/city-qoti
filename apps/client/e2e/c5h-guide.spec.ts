import { expect as baseExpect, test, type Browser, type Page } from '@playwright/test';
import { GUIDE_QUERY } from './helpers';
import { GUIDE_SEED } from './seeds';

// C5H, reworked in P8A: a new standard valley opens the County surveyor's welcome on both seats
// (the founder's clock waits while it is read in the first hour); each lens has its own list, with
// the partner's in a line under it; Show me points at the lane tool or the way to it; a Forester's
// Lodge with its door on the lane ticks `timber` on both screens; one seat hiding the guide leaves
// it on the other; and a valley made with the box unticked shows nothing. Commands go in through
// the debug hook; the notes, the card and the pointers are the real interface.

const shots = () => `${test.info().project.testDir}/../../../docs/build/screenshots`;

// Two SwiftShader pages on a shared machine are slow: be patient rather than flaky.
const expect = baseExpect.configure({ timeout: 120_000 });

interface GuideLike {
  step: number;
  id: string;
  hidden: boolean[];
  over: boolean;
}

const guide = (p: Page) =>
  p.evaluate(() => (window.__qoti as unknown as { guide(): GuideLike | null }).guide());
const submit = (p: Page, cmd: unknown) =>
  p.evaluate((c) => (window.__qoti as unknown as { submit(c: unknown): number }).submit(c), cmd);
const clock = (p: Page) =>
  p.evaluate(() => (window.__qoti as unknown as { clock(): { tick: number; speed: number } }).clock());

async function waitLive(page: Page): Promise<void> {
  await page.waitForFunction(() => window.__qoti?.status() === 'live', null, { timeout: 240_000 });
}

async function founder(browser: Browser) {
  const a = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  await a.goto(`/${GUIDE_QUERY}`);
  await a.getByTestId('new-online').click();
  await baseExpect(a.getByTestId('guide-new')).toBeChecked();
  // A known valley: the Forester's Lodge task needs woods by a lane (seeds.ts says why).
  await a.locator('details.tf-more-options').evaluate((d) => ((d as HTMLDetailsElement).open = true));
  await a.getByTestId('seed').fill(GUIDE_SEED);
  await a.getByTestId('found-valley').click();
  await waitLive(a);
  const tickAtLive = (await clock(a)).tick;
  const link = await a.getByTestId('invite-link').inputValue();
  await a.getByRole('button', { name: 'Done' }).click();
  return { a, link, tickAtLive };
}

async function joiner(browser: Browser, link: string) {
  const b = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  const invite = new URL(link);
  invite.search = GUIDE_QUERY;
  await b.goto(invite.toString());
  await b.getByTestId('join').click();
  await waitLive(b);
  return b;
}

test.afterEach(async ({ browser }) => {
  for (const c of browser.contexts()) await c.close();
});

test('the welcome, a list per lens, Show me, a tick on both screens, and hiding per seat', async ({
  browser,
}) => {
  // Two seats in software rendering, with paging, both lists and a tick: past 15 minutes on a busy box.
  test.setTimeout(1_200_000);
  const { a, link, tickAtLive } = await founder(browser);

  // The welcome opens by itself, with the way to skip and the notes to page through.
  const letter = a.getByTestId('guide-letter');
  await expect(letter).toBeVisible();
  await baseExpect(letter).toHaveAttribute('data-step', 'welcome');
  await baseExpect(letter).toContainText('Tobias Merriweather');
  await baseExpect(a.getByTestId('guide-skip')).toBeVisible();
  // The clock waits while the founder reads it in the first hour (a slow machine may load past it).
  if (tickAtLive < 150) {
    await expect.poll(async () => (await clock(a)).speed).toBe(0);
    await baseExpect(a.getByTestId('guide-letter-close')).toHaveText('Start the day');
  }
  await a.screenshot({ path: `${shots()}/c5h-first-letter.png` });
  // Paging: the next note is a task's, with its P.S.; the arrow keys page back.
  await a.getByTestId('guide-next').click();
  await baseExpect(letter).not.toHaveAttribute('data-step', 'welcome');
  await baseExpect(a.getByTestId('guide-ps')).toContainText('P.S.');
  await a.keyboard.press('ArrowLeft');
  await baseExpect(letter).toHaveAttribute('data-step', 'welcome');

  // The partner gets the welcome too.
  const b = await joiner(browser, link);
  await expect(b.getByTestId('guide-letter')).toHaveAttribute('data-step', 'welcome');
  for (const p of [a, b]) await p.getByTestId('guide-letter-close').click();
  if (tickAtLive < 150) await expect.poll(async () => (await clock(a)).speed).toBe(1);

  // A list per lens: the Ledger's five and the together task, the Hearth's five and the same.
  await a.getByTestId('lens-ledger').click();
  const card = a.getByTestId('guide-card');
  await expect(card).toHaveAttribute('data-lens', 'ledger');
  await baseExpect(a.getByTestId('guide-task-lane-to-gate')).toBeVisible();
  await baseExpect(a.getByTestId('guide-task-together')).toBeVisible();
  await baseExpect(a.getByTestId('guide-partner')).toContainText("The Hearth's list");
  await a.getByTestId('lens-hearth').click();
  await expect(card).toHaveAttribute('data-lens', 'hearth');
  await baseExpect(a.getByTestId('guide-task-first-flowers')).toBeVisible();
  await baseExpect(a.getByTestId('guide-task-lane-to-gate')).toHaveCount(0);
  // No pointer stands on screen until Show me is asked for.
  await baseExpect(a.getByTestId('guide-outline')).toHaveCount(0);

  // Show me at the lane: from the Hearth it points at the Ledger switch; in the Ledger, at the
  // Roads shelf or the lane tool itself.
  await a.getByTestId('guide-partner').click();
  await baseExpect(a.getByTestId('guide-task-lane-to-gate')).toBeVisible();
  await a.getByTestId('lens-ledger').click();
  await a.getByTestId('guide-task-lane-to-gate').click();
  await a.getByTestId('guide-show').click();
  const outline = a.getByTestId('guide-outline');
  await expect(outline).toBeVisible();
  expect(['tool-lane', 'tool-group-roads', 'lens-ledger']).toContain(
    await outline.getAttribute('data-target'),
  );
  // The gate is a place: a pin on screen, or a named chip at the edge.
  await expect(a.locator('[data-testid="guide-pin"], [data-testid="guide-chip"]').first()).toBeVisible();
  await a.screenshot({ path: `${shots()}/c5h-card-and-arrow.png` });

  // A Forester's Lodge with its door on the lane: `timber` ticks within the hour on both screens.
  const spot = await a.evaluate(() =>
    (
      window.__qoti as unknown as { findRoadSpot(d: string): { x: number; z: number; rot: number } | null }
    ).findRoadSpot('foresters-lodge'),
  );
  expect(spot).not.toBeNull();
  await submit(a, { t: 'build.place', def: 'foresters-lodge', x: spot!.x, z: spot!.z, rot: spot!.rot });
  await b.getByTestId('lens-ledger').click();
  await a.getByTestId('speed-3').click();
  for (const p of [a, b]) {
    await expect(p.getByTestId('guide-task-timber')).toHaveAttribute('data-done', 'true');
  }
  await a.screenshot({ path: `${shots()}/c5h-second-step.png` });

  // Seat 1 hides the guide in Settings: gone for seat 1, still there for seat 0, progress shared.
  await b.getByTestId('menu-open').click();
  await b.getByTestId('settings-open').click();
  await b.getByTestId('guide-setting').uncheck();
  await expect.poll(async () => (await guide(b))?.hidden[1]).toBe(true);
  await b.getByTestId('settings').locator('.actions .primary').click();
  await expect(b.getByTestId('guide-card')).toHaveCount(0);
  await expect(a.getByTestId('guide-card')).toBeVisible();
  expect((await guide(a))?.step).toBe((await guide(b))?.step);
});

test('a valley made with the box unticked shows no guide', async ({ browser }) => {
  test.setTimeout(600_000);
  const p = await (await browser.newContext()).newPage();
  await p.goto(`/${GUIDE_QUERY}`);
  await p.getByTestId('new-solo').click();
  await p.getByTestId('guide-new').uncheck();
  await p.getByTestId('found-valley').click();
  await waitLive(p);
  await expect.poll(async () => (await guide(p))?.over).toBe(true);
  // Give the interface a moment to have drawn anything it was going to.
  await p.waitForTimeout(2000);
  for (const id of ['guide-letter', 'guide-card', 'guide-outline', 'guide-pin', 'guide-chip'])
    await baseExpect(p.getByTestId(id)).toHaveCount(0);
});

// The surveyor writes to one founder in a solo valley: by the name typed on the title screen, or
// "founder" when none was typed; a valley for two still opens "Dear both,".
for (const [typed, salutation] of [
  ['Kat', 'Dear Kat,'],
  ['', 'Dear founder,'],
] as const) {
  test(`a solo valley's welcome opens "${salutation}" and leaves two short lists`, async ({ browser }) => {
    test.setTimeout(600_000);
    const p = await (await browser.newContext()).newPage();
    await p.goto(`/${GUIDE_QUERY}`);
    await p.getByTestId('new-solo').click();
    await baseExpect(p.getByTestId('guide-new')).toBeChecked();
    if (typed) await p.getByPlaceholder('What should the valley call you?').fill(typed);
    await p.getByTestId('found-valley').click();
    await waitLive(p);
    const letter = p.getByTestId('guide-letter');
    await expect(letter).toBeVisible();
    await baseExpect(letter).toHaveAttribute('data-step', 'welcome');
    await baseExpect(letter).toContainText(salutation);
    await baseExpect(letter).toContainText('two short lists');
    await baseExpect(letter).not.toContainText('Dear both');
  });
}
