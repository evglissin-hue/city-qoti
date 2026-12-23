import { expect, test, type Page } from '@playwright/test';
import { takeTool, waitLive } from './helpers';

// Where something happened, from the player's chair. A bench in the grown village has two things to
// remember. Its card turns over to the page that tells them. The Move tool picks it up and sets it down
// across the way: one question comes up with both of them written out. Leave it be, and nothing has moved.
// Move it anyway, and the bench stands there with nothing to tell; undo, and it is back with both of them,
// all while the clock stands still.

const QUERY = '?debug&clean&quality=low&noguide&fixture=grown&memories=bench';

interface Bench {
  id: number;
  place: string;
  fx: number;
  fz: number;
  memories: string[];
}
interface Hook {
  mirror(): {
    places: Map<string, { id: string; members: number[]; memories?: { kind: string; text: string }[] }>;
    decor: Map<number, { fx: number; fz: number }>;
  };
  renderer(): { pickEntity(x: number, y: number): { kind: string; id: number } | null };
}

/** The one place in town with something to remember, or the bench by its id once it has moved away. */
const bench = (page: Page, id?: number) =>
  page.evaluate((want): Bench | null => {
    const m = (window.__qoti as unknown as Hook).mirror();
    const place = [...m.places.values()].find((p) =>
      want === undefined ? p.memories : p.members.includes(want),
    );
    const piece = place && m.decor.get(want ?? place.members[0]!);
    if (!place || !piece) return null;
    return {
      id: want ?? place.members[0]!,
      place: place.id,
      fx: piece.fx,
      fz: piece.fz,
      memories: (place.memories ?? []).map((x) => x.text),
    };
  }, id);

/** Somewhere on the screen that is the bench and nothing in front of it. */
async function pixelOf(page: Page, b: Bench): Promise<{ x: number; y: number }> {
  const at = await page.evaluate(({ id, fx, fz }) => {
    const q = window.__qoti;
    const c = q.screenOfFp(fx, fz);
    if (!c) return null;
    for (let dy = -24; dy <= 8; dy += 4)
      for (let dx = -24; dx <= 24; dx += 4) {
        const hit = (q as unknown as Hook).renderer().pickEntity(c.x + dx, c.y + dy);
        if (hit?.kind === 'decor' && hit.id === id) return { x: c.x + dx, y: c.y + dy };
      }
    return null;
  }, b);
  if (!at) throw new Error('The bench is hidden from here');
  return at;
}

test('a bench with something to remember is asked about before it is moved, and undo brings it all back', async ({
  page,
}) => {
  // The grown village draws in software here, and every step of this waits for a frame of it.
  test.setTimeout(900_000);
  const slow = { timeout: 90_000 };
  await page.goto(`/${QUERY}`);
  await waitLive(page, 280_000);
  await page.getByTestId('speed-0').click();
  await expect.poll(() => page.evaluate(() => window.__qoti.clock()?.speed), slow).toBe(0);
  const before = (await bench(page))!;
  expect(before.memories).toHaveLength(2);

  // Its card, and the page on the other side of it.
  await page.evaluate((id) => window.__qoti.select({ kind: 'place', id }), before.place);
  await page.getByTestId('place-remembers').click();
  const told = page.getByTestId('place-happened');
  for (const text of before.memories) await expect(told).toContainText(text, slow);
  await page.getByTestId('place-turn-back').click();
  await expect(told).toBeHidden(slow);
  await page.evaluate(() => window.__qoti.select(null));

  // Both the bench and open ground well away from it in view.
  const [x, z] = [Math.floor(before.fx / 256), Math.floor(before.fz / 256)];
  let to: [number, number] | null = null;
  for (const [dx, dz] of [
    [6, 0],
    [-6, 0],
    [0, 6],
    [0, -6],
  ] as const) {
    await page.evaluate(([fx, fz]) => window.__qoti.focusTile(fx!, fz!, 22), [x + dx, z + dz]);
    await page.waitForTimeout(1500);
    const spot = await page.evaluate(() => window.__qoti.findDecorSpot('bench'));
    if (spot && Math.max(Math.abs(spot.tile[0] - x), Math.abs(spot.tile[1] - z)) > 3) to = spot.tile;
    if (to && (await pixelOf(page, before).catch(() => null))) break;
    to = null;
  }
  expect(to).not.toBeNull();

  const moveIt = async () => {
    const from = await pixelOf(page, (await bench(page))!);
    await page.mouse.move(from.x, from.y, { steps: 3 });
    await page.mouse.click(from.x, from.y);
    const there = (await page.evaluate(([tx, tz]) => window.__qoti.screenOf(tx!, tz!), to!))!;
    await page.mouse.move(there.x, there.y, { steps: 4 });
    await page.mouse.click(there.x, there.y);
  };
  const question = page.getByTestId('removal-confirm');

  // Asked, with both of them written out; left where it is.
  await takeTool(page, 'move');
  await moveIt();
  await expect(question).toBeVisible(slow);
  for (const text of before.memories) await expect(question).toContainText(text);
  await page.getByTestId('removal-keep').click();
  await expect(question).toBeHidden(slow);
  expect(await bench(page)).toEqual(before);

  // Asked again, and moved: it stands there with nothing to tell.
  await moveIt();
  await expect(question).toBeVisible(slow);
  await page.getByTestId('removal-ok').click();
  await expect.poll(async () => (await bench(page, before.id))?.fx, slow).not.toBe(before.fx);
  expect((await bench(page, before.id))?.memories ?? []).toEqual([]);

  // Undone the same evening: the bench, and what it remembers.
  await page.keyboard.press('Control+z');
  await expect.poll(() => bench(page), slow).toEqual(before);
});
