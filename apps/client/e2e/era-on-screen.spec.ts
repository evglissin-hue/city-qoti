import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { SHOTS_DIR } from './helpers';

// The Age of Steam on screen, in a real browser (docs/build/cycle-v5b-steam-light.md). The unit
// tests build these layers without a GPU, so a shader that will not compile passes all of them and
// draws nothing in the game (the plume's first one did): this drives the grown village with the
// plumes on and the era turned in this client's Mirror (never the sim) and fails on any program
// that does not link, then checks that the town's lamps take the light of their place.

/** The parts of the `?debug` hook this spec uses. */
interface Debug {
  status(): string;
  submit(cmd: { t: 'time.setSpeed'; speed: number }): void;
  setHour(h: number | null): void;
  grownInfo(): { center: [number, number]; street: [number, number] };
  look(x: number, z: number, distance: number, turn: number, tilt: number): void;
  stats(): { drawn: number };
  clock(): { tick: number; speed: number };
  mirror(): {
    lastTurn: { value: number };
    tick: { value: number };
    layers: { district: Uint8Array };
    apply(u: { t: number; events: unknown[]; patches: unknown[] }): void;
    occupant(x: number, z: number): number;
    water(x: number, z: number): number;
    tree(x: number, z: number): number;
    road(x: number, z: number): number;
  };
  renderer(): { layers: { id: string; plumes?(): unknown[]; eras?(): Map<number, string> }[] };
  decorShowcase(pieces: { def: string; x: number; z: number }[]): { pieces: number } | null;
}

/** The era's, Old Town's and the Town pages' pieces, a row each. */
const PIECE_ROWS = [
  ['gas-lamp', 'iron-bench', 'iron-railing', 'iron-railing'],
  ['old-town-lantern', 'heritage-plaque', 'hanging-basket', 'garden-gate', 'owl-box'],
  ['festival-pole', 'cold-frame', 'deck-chairs', 'rowing-boat'],
];

const TICKS_PER_HOUR = 200;
const TICKS_PER_DAY = TICKS_PER_HOUR * 24;
const START_HOUR = 6;

test('plumes draw, every shader links, and the lamps burn the light of their place', async ({ page }) => {
  test.setTimeout(420_000);
  const unlinked: string[] = [];
  page.on('console', (m) => {
    if (/failed to link/.test(m.text())) unlinked.push(m.text());
  });
  await page.setViewportSize({ width: 800, height: 500 });
  await page.route('**/api/**', (route) => route.abort());
  await page.goto('/?debug&fixture=grown&clean&fixedres&quality=medium&noguide&plumes=6');
  await page.waitForFunction(() => window.__qoti?.status() === 'live', null, { timeout: 240_000 });
  await page.evaluate(() => {
    const q = window.__qoti as unknown as Debug;
    q.submit({ t: 'time.setSpeed', speed: 0 });
    q.setHour(15);
    const info = q.grownInfo();
    q.look(info.center[0], info.center[1], 40, 0, 0);
  });
  await page.waitForFunction(() => (window.__qoti as unknown as Debug).clock().speed === 0, null, {
    timeout: 60_000,
  });

  // The plumes: six works smoke, and the frames after they appear link every program they use.
  await page.waitForFunction(
    () =>
      ((window.__qoti as unknown as Debug)
        .renderer()
        .layers.find((l) => l.id === 'effects')
        ?.plumes?.().length ?? 0) > 0,
    null,
    { timeout: 120_000 },
  );
  const drawn = await page.evaluate(() => (window.__qoti as unknown as Debug).stats().drawn);
  await page.evaluate(() => {
    const q = window.__qoti as unknown as Debug;
    const info = q.grownInfo();
    q.look(info.center[0], info.center[1], 40, 0.3, 0);
  });
  await page.waitForFunction((d) => (window.__qoti as unknown as Debug).stats().drawn >= d + 3, drawn, {
    timeout: 120_000,
  });
  await page.screenshot({ path: join(SHOTS_DIR, 'era-plumes.png') });
  expect(unlinked).toEqual([]);

  // The pieces: each stands on open ground beside the town and draws with the rest.
  const stood = await page.evaluate((rows) => {
    const q = window.__qoti as unknown as Debug;
    const m = q.mirror();
    const [cx, cz] = q.grownInfo().center.map(Math.round) as [number, number];
    const free = (x: number, z: number): boolean =>
      !m.occupant(x, z) && !m.water(x, z) && !m.tree(x, z) && !m.road(x, z);
    // The nearest 12 by 8 tiles of open ground to the town's middle.
    let at: [number, number] | null = null;
    for (let r = 0; r < 70 && !at; r++)
      for (let dz = -r; dz <= r && !at; dz++)
        for (let dx = -r; dx <= r && !at; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          let ok = true;
          for (let z = -4; ok && z <= 4; z++)
            for (let x = -6; ok && x <= 6; x++) ok = free(cx + dx + x, cz + dz + z);
          if (ok) at = [cx + dx, cz + dz];
        }
    if (!at) return 0;
    const [x, z] = at;
    const pieces = rows.flatMap((row, r) =>
      row.map((def, i) => ({ def, x: x - 3 + i * 1.6, z: z - 2 + r * 2 })),
    );
    const made = q.decorShowcase(pieces);
    q.look(x, z, 11, 0, -0.4);
    return made?.pieces ?? 0;
  }, PIECE_ROWS);
  expect(stood).toBe(PIECE_ROWS.flat().length);
  const shown = await page.evaluate(() => (window.__qoti as unknown as Debug).stats().drawn);
  await page.waitForFunction((d) => (window.__qoti as unknown as Debug).stats().drawn >= d + 3, shown, {
    timeout: 120_000,
  });
  await page.screenshot({ path: join(SHOTS_DIR, 'era-pieces.png') });
  expect(unlinked).toEqual([]);

  // The lamps: candles in the Old Age, gas once the Age of Steam is a week old, candles again
  // where an Old Town district is painted over them. The showcase's gas lamp (its first piece)
  // burns gas wherever and whenever it stands.
  const lampEras = () =>
    page.evaluate(() => {
      const eras = (window.__qoti as unknown as Debug).renderer().layers.find((l) => l.id === 'lights')!
        .eras!();
      const GAS_LAMP = 920000;
      return {
        gasLamp: eras.get(GAS_LAMP),
        rest: [...new Set([...eras].filter(([id]) => id !== GAS_LAMP).map(([, era]) => era))],
      };
    });
  expect(await lampEras()).toEqual({ gasLamp: 'steam', rest: ['old'] });
  await page.evaluate(
    ([tph, tpd, start]) => {
      const m = (window.__qoti as unknown as Debug).mirror();
      const today = Math.floor((m.tick.value + start! * tph!) / tpd!);
      m.apply({
        t: m.lastTurn.value,
        events: [
          { e: 'era.changed', v: { era: 'steam', since: today - 8, opens: { hearth: [], ledger: [] } } },
        ],
        patches: [],
      });
      (window.__qoti as unknown as Debug).setHour(22);
    },
    [TICKS_PER_HOUR, TICKS_PER_DAY, START_HOUR],
  );
  await expect.poll(lampEras, { timeout: 60_000 }).toEqual({ gasLamp: 'steam', rest: ['steam'] });
  const lit = await page.evaluate(() => (window.__qoti as unknown as Debug).stats().drawn);
  await page.waitForFunction((d) => (window.__qoti as unknown as Debug).stats().drawn >= d + 3, lit, {
    timeout: 120_000,
  });
  await page.screenshot({ path: join(SHOTS_DIR, 'era-gaslight.png') });

  await page.evaluate(() => {
    const m = (window.__qoti as unknown as Debug).mirror();
    const size = Math.round(Math.sqrt(m.layers.district.length));
    m.apply({
      t: m.lastTurn.value,
      events: [
        {
          e: 'districts.updated',
          d: [
            {
              id: 1,
              name: 'Old Town',
              drawnBy: 0,
              policy: 'old-town',
              style: null,
              era: 'steam',
              tiles: size * size,
            },
          ],
        },
      ],
      patches: [
        { layer: 'district', rect: [0, 0, size - 1, size - 1], data: new Uint8Array(size * size).fill(1) },
      ],
    });
  });
  await expect.poll(lampEras, { timeout: 60_000 }).toEqual({ gasLamp: 'steam', rest: ['old'] });
  expect(unlinked).toEqual([]);
});
