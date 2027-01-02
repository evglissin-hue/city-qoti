import { expect as baseExpect, test, type Browser, type Page } from '@playwright/test';
import { GUIDE_QUERY, SHOTS_DIR } from './helpers';
import { GUIDE_SEED } from './seeds';

// The first days (docs/spec/17-presentation.md, The first hour). A new standard valley has a postcard from the
// County surveyor on both seats, in words for its kind (the founder's clock waits for it in the first hour); then
// the two families at the gate ask for a thing each, in their own words and beside their own faces, one of each
// player; the card asks for one thing at a time, says what is wanted before it shows where and how, and goes on by
// itself as each is done; each of a pair has the half of their own lens; what one does is ticked on both screens; one
// seat hiding the guide leaves it on the other; and a valley made with the box unticked shows nothing. The card, the
// pointer and the tools are the real interface, pressed with the mouse; the Forester's Lodge goes in through the
// debug hook.

const shots = () => SHOTS_DIR;

// Two SwiftShader pages on a shared machine are slow: be patient rather than flaky.
const expect = baseExpect.configure({ timeout: 120_000 });

interface GuideLike {
  step: number;
  id: string;
  hidden: boolean[];
  over: boolean;
  asks?: { name: string; lens: string; at?: number }[];
}

const guide = (p: Page) =>
  p.evaluate(() => (window.__qoti as unknown as { guide(): GuideLike | null }).guide());
const submit = (p: Page, cmd: unknown) =>
  p.evaluate((c) => (window.__qoti as unknown as { submit(c: unknown): number }).submit(c), cmd);
const clock = (p: Page) =>
  p.evaluate(() => (window.__qoti as unknown as { clock(): { tick: number; speed: number } }).clock());
const chalk = (p: Page) =>
  p.evaluate(() => (window.__qoti as unknown as { chalk(): [number, number][] | null }).chalk());
const at = (p: Page, t: [number, number]) =>
  p.evaluate(
    ([x, z]) =>
      (
        window.__qoti as unknown as { screenOf(x: number, z: number): { x: number; y: number } | null }
      ).screenOf(x!, z!),
    t,
  );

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
  await a.getByRole('button', { name: 'Done', exact: true }).click();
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

/** Draws along what is chalked out, corner to corner, as anybody would. */
async function drawChalk(p: Page): Promise<void> {
  await p.waitForTimeout(2500);
  const tiles = await chalk(p);
  expect(tiles).not.toBeNull();
  let from = 0;
  for (let k = 1; k <= tiles!.length; k++) {
    const [a, b] = [tiles![from]!, tiles![k]];
    if (b && (b[0] === a[0] || b[1] === a[1])) continue;
    const [start, end] = [await at(p, a), await at(p, tiles![k - 1]!)];
    await p.mouse.move(start!.x, start!.y);
    await p.mouse.down();
    await p.mouse.move(end!.x, end!.y, { steps: 6 });
    await p.mouse.up();
    from = k - 1;
    if (!b) break;
  }
}

/** Presses what is pointed at, one thing after another, until what the card asks for is in hand. */
async function followPointer(p: Page): Promise<void> {
  const card = p.getByTestId('guide-card');
  const outline = p.getByTestId('guide-outline');
  for (let i = 0; i < 6 && (await card.getAttribute('data-turn')) === 'take'; i++) {
    await expect(outline).toBeVisible();
    const target = await outline.getAttribute('data-target');
    await p.getByTestId(target!).first().click();
    // Not again before it has moved on: pressed twice, a tray that has just opened is shut.
    await expect
      .poll(async () => ((await outline.count()) ? outline.getAttribute('data-target') : null))
      .not.toBe(target);
  }
  await expect(card).toHaveAttribute('data-turn', 'use');
}

test.afterEach(async ({ browser }) => {
  for (const c of browser.contexts()) await c.close();
});

test('the postcard, what the families ask for, a tick on both screens, and hiding per seat', async ({
  browser,
}) => {
  // Two seats in software rendering, with paging, both lists and a tick: past 15 minutes on a busy box.
  test.setTimeout(1_200_000);
  const { a, link, tickAtLive } = await founder(browser);

  // The welcome lies there by itself, a sentence or two of it, with the two ways on; no letter over the valley.
  const postcard = a.getByTestId('guide-welcome');
  await expect(postcard).toBeVisible();
  await baseExpect(postcard).toContainText('Tobias Merriweather');
  await baseExpect(a.getByTestId('guide-start')).toHaveText('Show me how');
  await baseExpect(a.getByTestId('guide-skip')).toBeVisible();
  await baseExpect(a.getByTestId('guide-letter')).toHaveCount(0);
  // The clock waits while the founder reads it in the first hour (a slow machine may load past it).
  if (tickAtLive < 150) {
    await expect.poll(async () => (await clock(a)).speed).toBe(0);
  }
  await a.screenshot({ path: `${shots()}/guide-postcard.png` });

  // The partner gets the welcome too.
  const b = await joiner(browser, link);
  await expect(b.getByTestId('guide-welcome')).toBeVisible();
  // Each is told which half is theirs, and starts in the lens it goes with.
  await expect(a.getByTestId('guide-half')).toContainText("the Hearth's");
  await expect(b.getByTestId('guide-half')).toContainText("the Ledger's");
  await expect(b.getByTestId('lens-ledger')).toHaveAttribute('aria-pressed', 'true');
  for (const p of [a, b]) await p.getByTestId('guide-start').click();
  if (tickAtLive < 150) await expect.poll(async () => (await clock(a)).speed).toBe(1);

  // Each has somebody at the gate who asks them for something, by name and in their own words; never the same one for
  // both, with what the other is at in a line under it.
  const card = a.getByTestId('guide-card');
  await expect(b.getByTestId('guide-card')).toHaveAttribute('data-step', 'lane-to-gate');
  await expect(card).toHaveAttribute('data-step', 'first-wish');
  const asks = (await guide(a))!.asks!;
  expect(asks.map((x) => x.lens).sort()).toEqual(['hearth', 'ledger']);
  for (const [p, lens] of [
    [a, 'hearth'],
    [b, 'ledger'],
  ] as const) {
    await baseExpect(p.getByTestId('guide-card')).toContainText(asks.find((x) => x.lens === lens)!.name);
    await baseExpect(p.getByTestId('guide-said')).toHaveCount(1);
  }
  await baseExpect(a.getByTestId('guide-partner')).toContainText('0 of 6');
  // The whole list is behind a fold.
  await baseExpect(a.getByTestId('guide-task-first-flowers')).toHaveCount(0);
  await a.getByTestId('guide-list').click();
  await baseExpect(a.getByTestId('guide-task-first-flowers')).toBeVisible();
  await baseExpect(a.getByTestId('guide-task-together')).toBeVisible();
  await a.getByTestId('guide-list').click();

  // What is wanted comes first. Where it goes is chalked out for whoever is still looking after a while, and the
  // button is pointed at after that; with the other lens up, the way back to one's own.
  const outline = a.getByTestId('guide-outline');
  await expect(card).toHaveAttribute('data-rung', '1');
  await expect.poll(() => chalk(a)).not.toBeNull();
  await baseExpect(outline).toHaveCount(0);
  await a.screenshot({ path: `${shots()}/guide-asked-and-chalked.png` });
  await a.getByTestId('lens-ledger').click();
  await expect(card).toHaveAttribute('data-rung', '2');
  await expect(outline).toHaveAttribute('data-target', 'lens-hearth');
  await expect(card).toHaveAttribute('data-step', 'first-wish');
  await followPointer(a);
  await expect(outline).toHaveCount(0);
  await expect(a.locator('[data-testid="guide-pin"], [data-testid="guide-chip"]').first()).toBeVisible();

  // The bench goes in where the chalk is: whoever asked for it has it that moment, on both screens, and the card has
  // gone on to the next thing.
  await a.getByTestId('guide-show').click();
  await a.waitForTimeout(2500);
  const door = (await at(a, (await chalk(a))![0]!))!;
  await a.mouse.click(door.x, door.y);
  await expect.poll(async () => (await guide(a))!.asks!.find((x) => x.lens === 'hearth')!.at).toBeDefined();
  await expect(b.getByTestId('guide-partner')).toContainText('1 of 6');
  await expect(card).toHaveAttribute('data-step', 'first-path');

  // "Take me there" has the footpath in hand and the camera over the chalk: six paces along it, corner to corner.
  await a.getByTestId('guide-show').click();
  await expect(card).toHaveAttribute('data-turn', 'use');
  await a.screenshot({ path: `${shots()}/guide-card-and-chalk.png` });
  await drawChalk(a);
  await expect(card).toHaveAttribute('data-step', 'first-flowers');
  await expect(b.getByTestId('guide-partner')).toContainText('2 of 6');
  await a.keyboard.press('Escape');

  // A Forester's Lodge with its door on the lane: `timber` ticks the hour its roof is on, on both screens.
  const spot = await a.evaluate(() =>
    (
      window.__qoti as unknown as { findRoadSpot(d: string): { x: number; z: number; rot: number } | null }
    ).findRoadSpot('foresters-lodge'),
  );
  expect(spot).not.toBeNull();
  await submit(a, { t: 'build.place', def: 'foresters-lodge', x: spot!.x, z: spot!.z, rot: spot!.rot });
  await a.getByTestId('guide-partner').click();
  await b.getByTestId('guide-list').click();
  await a.getByTestId('speed-3').click();
  for (const p of [a, b]) {
    await expect(p.getByTestId('guide-task-timber')).toHaveAttribute('data-done', 'true');
  }
  await a.screenshot({ path: `${shots()}/guide-second-step.png` });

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
  for (const id of [
    'guide-welcome',
    'guide-letter',
    'guide-card',
    'guide-outline',
    'guide-pin',
    'guide-chip',
  ])
    await baseExpect(p.getByTestId(id)).toHaveCount(0);
});

// What he says and what he asks for go by the kind of valley; and his notes, for whoever asks why, are written to
// one founder in a solo valley: by the name typed on the title screen, or "founder" when none was typed.
for (const [kind, typed, salutation, wanted] of [
  ['river', 'Kat', 'Dear Kat,', 'river'],
  ['garden', '', 'Dear founder,', 'lake'],
] as const) {
  test(`a ${kind} valley opens on what is wanted there, and its note opens "${salutation}"`, async ({
    browser,
  }) => {
    test.setTimeout(600_000);
    const p = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    await p.goto(`/${GUIDE_QUERY}`);
    await p.getByTestId('new-solo').click();
    await baseExpect(p.getByTestId('guide-new')).toBeChecked();
    // Deals until one of the kind lies on the table.
    const dealt = p.locator(`[data-testid^="valley-card-"][data-lean="${kind}"]`).first();
    await expect
      .poll(async () => {
        if (await dealt.count()) return true;
        await p.getByTestId('valley-deal').click();
        return false;
      })
      .toBe(true);
    await dealt.click();
    if (typed) await p.getByPlaceholder('What should the valley call you?').fill(typed);
    await p.getByTestId('found-valley').click();
    await waitLive(p);
    await expect(p.getByTestId('guide-welcome')).toHaveAttribute('data-lean', kind);
    await p.getByTestId('guide-start').click();
    await expect(p.getByTestId('guide-card')).toHaveAttribute('data-step', 'first-wish');
    // (Where the lake is too far for an evening they ask for a bench by the door.)
    await baseExpect(p.getByTestId('guide-said')).toContainText(new RegExp(`${wanted}|bench`));
    await p.getByTestId('guide-why').click();
    const letter = p.getByTestId('guide-letter');
    await expect(letter).toHaveAttribute('data-step', 'first-wish');
    await baseExpect(letter).toContainText(salutation);
    await baseExpect(letter).not.toContainText('Dear both');
    // Following what it points at, once it does, ends with the thing in hand.
    await p.getByTestId('guide-letter-close').click();
    await baseExpect(p.getByTestId('guide-outline')).toHaveCount(0);
    await followPointer(p);
  });
}
