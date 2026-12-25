import { expect, test, type Page } from '@playwright/test';
import { serialize, SIM_VERSION } from '@qoti/sim';
import { evening, piece, tileOf } from '../../../packages/sim/test/walk/kit';
import { waitLive } from './helpers';

// The evening walk (docs/spec/23-two-at-the-table.md, 3), two browsers at one table: they lay a way
// together, set off, see each other in the street, notice a thing each, and sit down; and in the morning
// what they noticed is the card, on both screens.
const relay = `http://localhost:${process.env.QOTI_RELAY_PORT ?? 8787}`;

interface WalkHook {
  submit(cmd: unknown): number;
  screenOf(x: number, z: number): { x: number; y: number } | null;
  focusTile(x: number, z: number, distance?: number): void;
  mirror(): {
    tick: { value: number };
    walk: {
      value: {
        now: { stage: string; points: { seat: number }[]; walkers: { seat: number }[] } | null;
        noticed: { id: number; by: number; text: string }[];
      } | null;
    };
    table: { value: { lines: { key: string; text: string }[] } | null };
  };
  renderer(): { strolling: number; strollScene: { step: number; folk: unknown[] } };
}

/**
 * The test village at five on a fair evening: a way down Lane A, across and back up Lane B to a bench, dark
 * on either lane (packages/sim/test/walk/noticed.test.ts walks the same one).
 */
async function village(): Promise<string[]> {
  const { state } = evening(17.05);
  state.map.charm.fill(40);
  piece(state, 'bench', 88, 72);
  for (let x = 40; x < 64; x++) state.map.footfallEve[tileOf(x, 50)] = 14;
  for (let x = 66; x < 90; x++) state.map.footfallEve[tileOf(x, 70)] = 14;
  state.walk.told = 0;
  state.table.day = 3;
  const res = await fetch(`${relay}/api/valleys`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      seed: 'evening-walk',
      settings: state.settings,
      snapshot: {
        t: state.lastTurn,
        simVersion: SIM_VERSION,
        data: Buffer.from(serialize(state)).toString('base64'),
      },
    }),
  });
  expect(res.ok).toBe(true);
  return ((await res.json()) as { invites: string[] }).invites;
}

async function sit(page: Page, invite: string): Promise<void> {
  await page.goto(`/?debug&clean&quality=low&noguide${invite}`);
  await page.getByTestId('join').click();
  await waitLive(page);
}

const now = (page: Page) =>
  page.evaluate(() => (window.__qoti as unknown as WalkHook).mirror().walk.value!.now);

test('two of you lay a way, walk it, notice a thing each and sit down, and in the morning that is the card', async ({
  browser,
}) => {
  test.setTimeout(900_000);
  const size = { viewport: { width: 1024, height: 700 } };
  const invites = await village();
  const a = await (await browser.newContext(size)).newPage();
  const b = await (await browser.newContext(size)).newPage();
  await sit(a, invites[0]!);
  await sit(b, invites[1]!);

  // The lantern comes with the usual way laid. They take that up and lay one of their own, a point each.
  await a.evaluate(() => (window.__qoti as unknown as WalkHook).submit({ t: 'time.setSpeed', speed: 0 }));
  const points = async (page: Page): Promise<number> => (await now(page))?.points.length ?? 0;
  await a.getByTestId('table-object-lantern').click();
  await expect.poll(() => points(a), { timeout: 60_000 }).toBeGreaterThan(0);
  for (let n = await points(a); n > 0; n--) {
    await a.getByTestId('way-back').click();
    await expect.poll(() => points(a), { timeout: 60_000 }).toBe(n - 1);
  }
  for (const [page, x, z, n] of [
    [a, 40, 50, 1],
    [b, 90, 70, 2],
  ] as const) {
    if (page === b) await b.getByTestId('table-object-lantern').click();
    await page.evaluate(([x, z]) => (window.__qoti as unknown as WalkHook).focusTile(x, z, 26), [
      x,
      z,
    ] as const);
    await page.waitForTimeout(1500);
    const p = await page.evaluate(([x, z]) => (window.__qoti as unknown as WalkHook).screenOf(x, z), [
      x,
      z,
    ] as const);
    await page.mouse.move(p!.x, p!.y);
    await page.mouse.click(p!.x, p!.y);
    for (const both of [a, b]) await expect.poll(() => points(both), { timeout: 60_000 }).toBe(n);
  }
  for (const page of [a, b]) {
    expect((await now(page))!.points.map((x) => x.seat)).toEqual([0, 1]);
    await expect(page.getByTestId('way-card')).toBeVisible();
  }

  // One sets off, the other has the same key.
  await a.keyboard.press('y');
  await expect(b.getByTestId('walk-door')).toBeVisible({ timeout: 60_000 });
  await b.keyboard.press('y');
  for (const page of [a, b]) {
    await expect(page.getByTestId('stroll')).toBeVisible({ timeout: 60_000 });
    await expect
      .poll(
        () => page.evaluate(() => (window.__qoti as unknown as WalkHook).renderer().strollScene.folk.length),
        {
          timeout: 60_000,
        },
      )
      .toBe(2);
  }

  // A thing each, by looking at it and pressing.
  for (const [page, other] of [
    [a, b],
    [b, a],
  ] as const) {
    await a.evaluate(() => (window.__qoti as unknown as WalkHook).submit({ t: 'time.setSpeed', speed: 1 }));
    await expect(page.getByTestId('stroll-slip')).toBeVisible({ timeout: 180_000 });
    await a.evaluate(() => (window.__qoti as unknown as WalkHook).submit({ t: 'time.setSpeed', speed: 0 }));
    await page.keyboard.press('e');
    await expect(page.getByTestId('stroll-tags-mine')).toHaveAttribute('data-n', '1', { timeout: 60_000 });
    await expect(other.getByTestId('stroll-tags-theirs')).toHaveAttribute('data-n', '1', { timeout: 60_000 });
  }

  // They sit down at the end, and what they noticed is read over.
  await a.evaluate(() => (window.__qoti as unknown as WalkHook).submit({ t: 'time.setSpeed', speed: 1 }));
  for (const page of [a, b]) {
    await expect.poll(async () => (await now(page))?.stage, { timeout: 240_000 }).toBe('sat');
    await expect(page.getByTestId('stroll-tomorrow').locator('li')).toHaveCount(2, { timeout: 30_000 });
  }
  const said = await a.evaluate(() =>
    (window.__qoti as unknown as WalkHook).mirror().walk.value!.noticed.map((n) => n.text),
  );

  // Home, and the night goes by. In the morning that is the card, on both screens: all of what they noticed, and
  // beside it only what the town would ask of the two of them and what will not wait, a line to a lane at most
  // (TABLE.afterWalk and overWalk; packages/sim/test/table/deal.test.ts holds the deal to it).
  await a.keyboard.press('Escape');
  await b.keyboard.press('Escape');
  await expect.poll(async () => await now(a), { timeout: 60_000 }).toBeNull();
  for (const page of [a, b])
    await page.evaluate(() =>
      (window.__qoti as unknown as WalkHook).submit({ t: 'time.setSpeed', speed: 3 }),
    );
  for (const page of [a, b]) {
    const card = () =>
      page.evaluate(() =>
        (window.__qoti as unknown as WalkHook)
          .mirror()
          .table.value?.lines.map((l) => ({ text: l.text, walk: l.key.startsWith('walk:') })),
      );
    await expect
      .poll(
        async () =>
          (await card())
            ?.filter((l) => l.walk)
            .map((l) => l.text)
            .sort(),
        { timeout: 300_000, intervals: [2000] },
      )
      .toEqual([...said].sort());
    expect((await card())!.filter((l) => !l.walk).length).toBeLessThanOrEqual(3);
  }
});
