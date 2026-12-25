#!/usr/bin/env node
// The shots tool: named scenes of the running game, as pictures, for a pull request, a look review
// or a before and after. It drives the dev client (`npm run dev` in another terminal) with Playwright
// and writes to shots/ at the repository root (ignored by git; docs/build/screenshots/README.md).
//
//   npm run shots                     every scene but stills and kinds
//   npm run shots -- grown books      some scenes
//   npm run shots -- --list           the scenes and what each shows
//   npm run shots -- grown --tag before --quality high --size 1440x900
//
// `stills` and `kinds` write into the tree: the title's two pictures of the real renderer, and the
// five on the New Valley cards (apps/client/src/app/title/stills/, about a hundred KB each), redrawn
// when the look of the game changes.
//
// Do not edit client, art or sim source while a run is going: the dev server reloads the page on
// every change, and the run fails halfway ("Execution context was destroyed") or, worse, mixes
// pictures of the old look and the new. Take the before set, then edit, then take the after set.
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { KINDS, lay } from './kinds.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const { chromium } = createRequire(join(root, 'package.json'))('playwright');

/** The books opened by `books`, door by door as the Books shelf has them (ui/shelf.ts), then the rest. */
const BOOKS = [
  'wishes',
  'festival',
  'letters',
  'balances',
  'purse',
  'businesses',
  'watch',
  'notebook',
  'patterns',
  'town-book',
  'districts',
  'chronicle',
  'achievements',
  'field-guide',
  'storybook',
  'projects',
  'charter',
  'people',
  'plans',
];

/** Camera stands on the grown village: distance, turn, tilt, hour. */
const LOOKS = [
  ['valley-noon', 140, 0.4, -0.75, 11],
  ['town-noon', 60, 0.4, -0.7, 11],
  ['street-noon', 26, 0.9, -0.55, 11],
  ['close-afternoon', 14, 2.2, -0.42, 16],
  ['street-golden', 26, 0.9, -0.55, 18.5],
  ['street-dusk', 26, 0.9, -0.55, 19.5],
  ['street-night', 26, 0.9, -0.55, 22],
  ['town-night', 60, 0.4, -0.7, 22],
];

/** Stands on the grown village drawn as the Age of Steam: the default camera and the street. */
const STEAM_LOOKS = [
  ['town-day', 60, 0.4, -0.7, 11],
  ['street-day', 26, 0.9, -0.55, 11],
  ['close-day', 14, 2.2, -0.42, 15],
  ['town-golden', 60, 0.4, -0.7, 18.5],
  ['street-golden', 26, 0.9, -0.55, 18.5],
  ['town-night', 60, 0.4, -0.7, 22],
  ['street-night', 26, 0.9, -0.55, 22],
];

const SCENES = {
  title: 'the title, day and dusk, with the live backdrop',
  first: 'a new solo valley at its first frame, the welcome letter open',
  grown: 'the grown village from valley, town and street distance, noon to night',
  steam: 'the grown village drawn as the Age of Steam (the debug era switch): day, golden hour, night',
  books: 'every book of the grown village, opened in turn',
  cards: 'the evening edition and the season card of the grown village',
  pieces:
    "the Age of Steam's, Old Town's and the Town pages' pieces on open ground, near and far, noon and night",
  gaslight: 'the grown village by night in the Old Age and by gas, and a row of lamps half in an Old Town',
  plumes: "a works' smoke by day in a light air and at golden hour in a gale",
  clothes: 'the same folk in the Old Age, on the third day of the Age of Steam and a season on',
  'era-evening': 'the evening the era turns: the warmer dusk, the gas lamps, the fireworks',
  'band-night': "the bandstand's evening set on a band night",
  town: "the Town's pages on the debug fixture: the board, the trial, the era's title card, districts, a contract, smoke",
  stills: "redraws the title's two stills into apps/client/src/app/title/stills/ (writes into the tree)",
  kinds: 'redraws the five pictures on the New Valley cards into the same place (writes into the tree)',
};
/** The scenes that write into the tree, so a run of everything leaves them out. */
const INTO_THE_TREE = ['stills', 'kinds'];

function parse(argv) {
  const o = { scenes: [], base: 'http://localhost:5173', quality: 'medium', size: [1440, 900], tag: '' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--list') o.list = true;
    else if (a === '--base') o.base = argv[++i];
    else if (a === '--quality') o.quality = argv[++i];
    else if (a === '--tag') o.tag = argv[++i];
    else if (a === '--size') o.size = argv[++i].split('x').map(Number);
    else if (a.startsWith('--')) throw new Error(`Unknown option ${a}`);
    else o.scenes.push(a);
  }
  if (o.scenes.length === 0) o.scenes = Object.keys(SCENES).filter((s) => !INTO_THE_TREE.includes(s));
  for (const s of o.scenes) if (!(s in SCENES)) throw new Error(`Unknown scene ${s} (--list names them)`);
  return o;
}

const opts = parse(process.argv.slice(2));
if (opts.list) {
  for (const [k, v] of Object.entries(SCENES)) console.log(`${k.padEnd(11)} ${v}`);
  process.exit(0);
}
try {
  await fetch(opts.base);
} catch {
  console.error(`Nothing answers at ${opts.base}. Start the game first: npm run dev`);
  process.exit(1);
}

const out = join(root, 'shots');
mkdirSync(out, { recursive: true });
const name = (n) => join(out, `${n}${opts.tag ? `-${opts.tag}` : ''}.png`);
const browser = await chromium.launch({
  // A machine without a GPU draws in software: slow, but the pictures are the same.
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
  ...(process.env.QOTI_CHROMIUM ? { executablePath: process.env.QOTI_CHROMIUM } : {}),
});
const [width, height] = opts.size;

async function page(size = [width, height], more = {}) {
  const p = await browser.newPage({ viewport: { width: size[0], height: size[1] }, ...more });
  p.on('pageerror', (e) => console.log(`  page error: ${e.message}`));
  return p;
}

async function save(p, n) {
  await p.screenshot({ path: name(n) });
  console.log(`  ${name(n)}`);
}

async function live(p) {
  await p.waitForFunction(() => window.__qoti?.status() === 'live', null, { timeout: 240_000 });
}

/** The grown village, paused, with no guide (`more` adds to the address: `&era=steam`, `&project=all`). */
async function grown(more = '') {
  const p = await page();
  await p.goto(`${opts.base}/?debug&quality=${opts.quality}&fixture=grown&noguide${more}`);
  await live(p);
  await p
    .getByTestId('speed-0')
    .click()
    .catch(() => {});
  // The click can land before the bar listens: a scene that writes to the Mirror needs the pause.
  if (await p.evaluate(() => window.__qoti.clock()?.speed !== 0))
    await p
      .getByTestId('speed-0')
      .click()
      .catch(() => {});
  const start = await p.evaluate(() => {
    const [x0, z0, x1, z1] = window.__qoti.mirror().meta.startArea;
    return [(x0 + x1) / 2, (z0 + z1) / 2];
  });
  return { p, start };
}

/** Ticks in an hour and a day, and the hour a valley starts at (packages/sim/src/constants.ts). */
const TPH = 200;
const TPD = TPH * 24;
const START = 6;

/**
 * Turns this client's Mirror (never the sim) to the Age of Steam: `daysAgo` days ago at midnight,
 * or this morning with its Chronicle entry (`daysAgo` 0), so tonight is the era's evening.
 */
async function steam(p, daysAgo) {
  await p.evaluate(
    ([ago, tph, tpd, start]) => {
      const m = window.__qoti.mirror();
      const tick = m.tick.value;
      const today = Math.floor((tick + start * tph) / tpd);
      const events = [
        { e: 'era.changed', v: { era: 'steam', since: today - ago, opens: { hearth: [], ledger: [] } } },
      ];
      if (ago === 0)
        events.push({
          e: 'chronicle.added',
          c: {
            id: 90_000,
            tick: Math.min(tick, today * tpd + 2 * tph),
            kind: 'era-began',
            text: 'The Age of Steam began.',
            refs: [],
            seats: [],
          },
        });
      m.apply({ t: m.lastTurn.value, events, patches: [] });
    },
    [daysAgo, TPH, TPD, START],
  );
  await eraCardAway(p);
}

/**
 * Puts the era's title card away, which would stand in front of every picture (it has its own in the
 * town scene). It opens with a frame after the turn, and a frame can take seconds without a GPU.
 */
async function eraCardAway(p) {
  await p.waitForFunction(() => window.__qoti.ui().eraCard.value, null, { timeout: 8000 }).catch(() => {});
  await p.evaluate(() => (window.__qoti.ui().eraCard.value = null));
}

/** A clear patch of the grown village's outskirts, `w` by `d` tiles about the tile returned. */
async function openGround(p, w, d) {
  return p.evaluate(
    ([hw, hd]) => {
      const q = window.__qoti;
      const m = q.mirror();
      const [cx, cz] = q.grownInfo().center.map(Math.round);
      const free = (x, z) => !m.occupant(x, z) && !m.water(x, z) && !m.tree(x, z) && !m.road(x, z);
      for (let r = 0; r < 70; r++)
        for (let dz = -r; dz <= r; dz++)
          for (let dx = -r; dx <= r; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
            let ok = true;
            for (let z = -hd; ok && z <= hd; z++)
              for (let x = -hw; ok && x <= hw; x++) ok = free(cx + dx + x, cz + dz + z);
            if (ok) return [cx + dx, cz + dz];
          }
      return null;
    },
    [Math.ceil(w / 2), Math.ceil(d / 2)],
  );
}

/** Gives every showcase lamp of `defs` a candle tonight (in this Mirror only), lit as the town's own are. */
async function candles(p, defs) {
  await p.evaluate(
    ([ids, tph, tpd, start]) => {
      const m = window.__qoti.mirror();
      const v = m.supplies.value;
      if (!v) return;
      const lit = { reach: v.night * tpd + (18 - start) * tph, out: (v.night + 1) * tpd + (7 - start) * tph };
      const lamps = [...m.decor.values()]
        .filter((d) => ids.includes(d.def) && d.id >= 900_000)
        .filter((d) => !v.lamps.some((l) => l.id === d.id))
        .map((d) => ({ id: d.id, ...lit }));
      const all = [...v.lamps, ...lamps].sort((a, b) => a.id - b.id);
      m.apply({
        t: m.lastTurn.value,
        events: [{ e: 'supplies.updated', s: { ...v, lamps: all } }],
        patches: [],
      });
    },
    [defs, TPH, TPD, START],
  );
}

/** Stands the camera at an absolute turn and tilt (`__qoti.look` turns from where it stands). */
const stood = new WeakMap();
async function look(p, x, z, d, turn, tilt) {
  const [t0, l0] = stood.get(p) ?? [0, 0];
  stood.set(p, [turn, tilt]);
  await p.evaluate(
    ([a, b, dd, t, tl]) => window.__qoti.look(a, b, dd, t, tl),
    [x, z, d, turn - t0, tilt - l0],
  );
}
/** `look`, then the same stand moved `nearer` tiles toward the camera, so the subject sits mid-frame. */
async function frame(p, x, z, d, turn, tilt, nearer) {
  await look(p, x, z, d, turn, tilt);
  const [dx, dz] = await p.evaluate(
    ([a, b]) => {
      const at = window.__qoti.renderer().camera.position;
      const n = Math.hypot(at.x - a, at.z - b) || 1;
      return [(at.x - a) / n, (at.z - b) / n];
    },
    [x, z],
  );
  await look(p, x + dx * nearer, z + dz * nearer, d, turn, tilt);
}
const hourOf = (p, h) => p.evaluate((hh) => window.__qoti.setHour(hh), h);

/** The pieces drawn by `pieces`, a row to a family. */
const PIECE_ROWS = [
  ['gas-lamp', 'iron-bench', 'iron-railing', 'iron-railing', 'lantern', 'bench'],
  ['old-town-lantern', 'heritage-plaque', 'hanging-basket', 'garden-gate', 'owl-box'],
  ['festival-pole', 'cold-frame', 'deck-chairs', 'rowing-boat'],
];

const run = {
  async pieces() {
    const { p } = await grown();
    const [x, z] = await openGround(p, 12, 8);
    const pieces = [];
    PIECE_ROWS.forEach((row, r) => {
      let at = x - 4.5;
      for (const def of row) {
        pieces.push({ def, x: at, z: z - 2 + r * 2.2 });
        at += def === 'iron-railing' ? 1 : 1.7;
      }
    });
    await p.evaluate((ps) => window.__qoti.decorShowcase(ps), pieces);
    await candles(p, ['gas-lamp', 'old-town-lantern', 'lantern']);
    for (const [n, hour, d, tilt] of [
      ['noon', 11, 11, -0.8],
      ['night', 22, 11, -0.8],
      ['far-noon', 11, 34, -0.8],
    ]) {
      await hourOf(p, hour);
      await look(p, x - 1.2, z + 0.4, d, 0, tilt);
      await p.waitForTimeout(8000);
      await save(p, `pieces-${n}`);
    }
    await p.close();
  },

  async gaslight() {
    const { p, start } = await grown();
    const info = await p.evaluate(() => window.__qoti.grownInfo());
    const [sx, sz] = info.street;
    await hourOf(p, 22);
    for (const [n, d, x, z] of [
      ['street', 26, sx, sz],
      ['town', 60, start[0], start[1]],
    ]) {
      await look(p, x, z, d, n === 'street' ? 0.9 : 0.4, n === 'street' ? -0.55 : -0.7);
      await p.waitForTimeout(9000);
      await save(p, `gaslight-old-${n}`);
    }
    await steam(p, 8);
    for (const [n, d, x, z] of [
      ['town', 60, start[0], start[1]],
      ['street', 26, sx, sz],
    ]) {
      await look(p, x, z, d, n === 'street' ? 0.9 : 0.4, n === 'street' ? -0.55 : -0.7);
      await p.waitForTimeout(9000);
      await save(p, `gaslight-steam-${n}`);
    }
    // By district: a row of lamp posts on open ground, the east half of it painted an Old Town.
    const [gx, gz] = await openGround(p, 14, 4);
    const row = [];
    for (let i = 0; i < 6; i++) row.push({ def: 'lamp-post', x: gx - 6 + i * 2.4, z: gz });
    await p.evaluate((ps) => window.__qoti.decorShowcase(ps), row);
    await candles(p, ['lamp-post']);
    await p.evaluate(
      ([cx, cz]) => {
        const m = window.__qoti.mirror();
        const [x0, x1, z0, z1] = [
          Math.round(cx),
          Math.round(cx) + 12,
          Math.round(cz) - 6,
          Math.round(cz) + 6,
        ];
        const data = new Uint8Array((x1 - x0 + 1) * (z1 - z0 + 1)).fill(1);
        const d = {
          id: 1,
          name: 'Old Town',
          drawnBy: 0,
          policy: 'old-town',
          style: null,
          era: 'steam',
          tiles: data.length,
        };
        m.apply({
          t: m.lastTurn.value,
          events: [{ e: 'districts.updated', d: [d] }],
          patches: [{ layer: 'district', rect: [x0, z0, x1, z1], data }],
        });
      },
      [gx, gz],
    );
    for (const [n, hour] of [
      ['dusk', 18.5],
      ['night', 22],
    ]) {
      await hourOf(p, hour);
      await look(p, gx, gz, 13, 0, -0.75);
      await p.waitForTimeout(9000);
      await save(p, `gaslight-by-district-${n}`);
    }
    await p.close();
  },

  async plumes() {
    const { p } = await grown();
    for (const [n, strength, dir, hour] of [
      ['light-air-day', 1, 2, 15],
      ['gale-golden-hour', 3, 6, 18.6],
    ]) {
      await hourOf(p, hour);
      // Six works smoke today, thick to thin, in this wind (written again for each picture: a
      // running sim's next word on a building is the truth again).
      const at = await p.evaluate(
        ([st, dd]) => {
          const m = window.__qoti.mirror();
          const works = [...m.buildings.values()].filter((b) => b.stage === 'built' && b.trade).slice(0, 6);
          const events = works.map((b, i) => ({
            e: 'building.updated',
            b: { ...b, smoke: [100, 60, 25][i % 3] },
          }));
          const w = m.weather.value ?? { today: 'clear', forecast: [], events: [], frozen: false };
          events.push({ e: 'weather.updated', w: { ...w, wind: { dir: dd, strength: st } } });
          m.apply({ t: m.lastTurn.value, events, patches: [] });
          return works.map((b) => [b.x, b.z]);
        },
        [strength, dir],
      );
      if (!at.length) break;
      await look(p, at[0][0] + 1, at[0][1] + 1, 18, 0.7, -0.5);
      await p.waitForTimeout(12_000);
      await save(p, `plumes-${n}`);
    }
    await p.close();
  },

  async clothes() {
    const { p } = await grown();
    // A crowd on open ground (in this Mirror only), dressed as residents are: by the era and the day.
    const [x, z] = await openGround(p, 8, 8);
    await p.evaluate(([a, b]) => window.__qoti.synthResidents(70, { center: [a, b], radius: 3.2 }), [x, z]);
    await hourOf(p, 12);
    for (const [n, ago] of [
      ['old', -1],
      ['third-day', 2],
      ['season-on', 7],
    ]) {
      if (ago >= 0) await steam(p, ago);
      await p.evaluate(() => window.__qoti.mirror().hamletRevision.value++);
      await frame(p, x, z, 4.6, 0, -1, 1.6);
      await p.waitForTimeout(8000);
      await save(p, `clothes-${n}`);
    }
    await p.evaluate(() => window.__qoti.openPanel('people'));
    await p.waitForTimeout(1500);
    await save(p, 'clothes-people-book');
    await p.close();
  },

  async 'era-evening'() {
    const { p, start } = await grown();
    const info = await p.evaluate(() => window.__qoti.grownInfo());
    const [sx, sz] = info.street;
    for (const tag of ['before', 'turned']) {
      if (tag === 'turned') await steam(p, 0);
      await hourOf(p, 19.5);
      await look(p, sx, sz, 26, 0.9, -0.55);
      await p.waitForTimeout(9000);
      await save(p, `era-evening-dusk-${tag}`);
    }
    await hourOf(p, 21.2);
    await look(p, start[0], start[1], 60, 0.4, -0.6);
    await p
      .getByTestId('speed-1')
      .click()
      .catch(() => {});
    await p.evaluate(([x, z]) => window.__qoti.fireworks(x, z, 6), start);
    await p.waitForTimeout(7000);
    await save(p, 'era-evening-fireworks');
    await p.close();
  },

  async 'band-night'() {
    const { p } = await grown('&project=all');
    // Tonight is a band night (in this Mirror only): the bandstand's place draws for a performance.
    // Written again before each picture, for the sim's next word on its places is the truth again.
    const night = () =>
      p.evaluate(() => {
        const m = window.__qoti.mirror();
        const b = [...m.buildings.values()].find((v) => v.def === 'bandstand' && v.stage === 'built');
        if (!b) return null;
        const places = [...m.places.values()];
        const mine = places.find((v) => v.members.includes(b.id)) ?? places[0];
        const tonight = { ...mine, parts: { ...mine.parts, performance: 8 } };
        if (!mine.members.includes(b.id))
          Object.assign(tonight, { id: `host:${b.id}`, def: 'bandstand', members: [b.id] });
        m.apply({
          t: m.lastTurn.value,
          events: [
            { e: 'places.updated', p: { places: [...places.filter((v) => v.id !== tonight.id), tonight] } },
          ],
          patches: [],
        });
        return [b.x + 1.5, b.z + 1.5];
      });
    const stand = await night();
    if (!stand) return void (await p.close());
    await steam(p, 8);
    for (const [n, hour] of [
      ['afternoon', 16],
      ['evening', 20.5],
    ]) {
      await hourOf(p, hour);
      await night();
      await p.waitForTimeout(1500);
      // From the listeners' side of the stand (the plan knows where they stand).
      const side = await p.evaluate(() => {
        const b = window.__qoti.band();
        if (!b?.listeners.length) return null;
        const mx = b.listeners.reduce((a, l) => a + l.x, 0) / b.listeners.length - b.x;
        const mz = b.listeners.reduce((a, l) => a + l.z, 0) / b.listeners.length - b.z;
        return [mx, mz];
      });
      for (const flip of [0, Math.PI]) {
        const yaw = await p.evaluate(
          ([s, f]) => (s ? Math.atan2(s[0], s[1]) + f : f) - window.__qoti.renderer().rig.look.yaw,
          [side, flip],
        );
        stood.set(p, [0, stood.get(p)?.[1] ?? 0]);
        const n2 = side ? Math.hypot(side[0], side[1]) || 1 : 1;
        const toward = side ? [(side[0] / n2) * 2.2, (side[1] / n2) * 2.2] : [0, 0];
        await look(p, stand[0] + toward[0], stand[1] + toward[1], 9, yaw, -1);
        const near = await p.evaluate(
          ([s, c]) => {
            if (!s) return true;
            const at = window.__qoti.renderer().camera.position;
            return (at.x - c[0]) * s[0] + (at.z - c[1]) * s[1] > 0;
          },
          [side, stand],
        );
        if (near) break;
      }
      await p.waitForTimeout(9000);
      await save(p, `band-night-${n}`);
    }
    await p.close();
  },

  async title() {
    for (const light of ['day', 'dusk']) {
      const p = await page();
      await p.goto(`${opts.base}/?backdrop=live&titleLight=${light}&quality=${opts.quality}`);
      await p.locator('.title-backdrop[data-backdrop="live"]').waitFor({ timeout: 120_000 });
      await p.waitForTimeout(6000);
      await save(p, `title-${light}`);
      await p.close();
    }
  },

  async first() {
    const p = await page();
    await p.goto(`${opts.base}/?debug&quality=${opts.quality}`);
    await p.getByTestId('new-solo').click();
    await p.getByTestId('found-valley').click();
    await p.getByTestId('guide-letter').waitFor({ timeout: 120_000 });
    await p.waitForTimeout(6000);
    await save(p, 'first-frame');
    await p.close();
  },

  async grown() {
    const { p, start } = await grown();
    for (const [n, d, turn, tilt, hour] of LOOKS) {
      await p.evaluate((h) => window.__qoti.setHour(h), hour);
      await p.evaluate(([x, z, dd, t, tl]) => window.__qoti.look(x, z, dd, t, tl), [...start, d, turn, tilt]);
      await p.waitForTimeout(9000);
      await save(p, `grown-${n}`);
    }
    await p.close();
  },

  async steam() {
    // Every building as the Age of Steam builds it, grown homes in the Steam styles.
    const { p, start } = await grown('&era=steam&style=steam');
    for (const [n, d, turn, tilt, hour] of STEAM_LOOKS) {
      await p.evaluate((h) => window.__qoti.setHour(h), hour);
      await p.evaluate(([x, z, dd, t, tl]) => window.__qoti.look(x, z, dd, t, tl), [...start, d, turn, tilt]);
      await p.waitForTimeout(9000);
      await save(p, `steam-${n}`);
    }
    await p.close();
  },

  async books() {
    const { p } = await grown();
    for (const id of BOOKS) {
      await p.evaluate((i) => window.__qoti.openPanel(i), id);
      await p.waitForTimeout(1500);
      await save(p, `book-${id}`);
    }
    await p.close();
  },

  async cards() {
    const { p } = await grown();
    if (await p.evaluate(() => window.__qoti.edition())) {
      await p.waitForTimeout(1500);
      await save(p, 'card-edition');
      await p.getByTestId('edition-close').click();
    }
    if (await p.evaluate(() => window.__qoti.showSeasonCard())) {
      await p.waitForTimeout(1500);
      await save(p, 'card-season');
    }
    await p.close();
  },

  async town() {
    // The Town's story on the debug fixture (apps/client/src/app/townFixture.ts), each page in both
    // lenses, by day and by lamplight, at the width the game is most often played at.
    const at = async (spec) => {
      const p = await page([1250, 800]);
      await p.goto(
        `${opts.base}/?debug&clean&quality=${opts.quality}&noguide&fixture=grown&town=${spec},stopped`,
      );
      await live(p);
      await p.waitForTimeout(3000);
      return p;
    };
    const fourWays = async (p, n) => {
      for (const lens of ['ledger', 'hearth']) {
        await p.evaluate((l) => window.__qoti.setLens(l), lens);
        for (const [light, hour] of [
          ['day', 12],
          ['lamplight', 21],
        ]) {
          await p.evaluate((h) => window.__qoti.setHour(h), hour);
          await p.waitForTimeout(2500);
          await save(p, `town-${n}-${lens}-${light}`);
        }
      }
      await p.evaluate(() => window.__qoti.setHour(null));
    };
    const panel = (p, id) => p.evaluate((i) => window.__qoti.openPanel(i), id);

    let p = await at('posted');
    await panel(p, 'charter');
    await fourWays(p, 'charter-posted');
    await p.close();

    p = await at('claimed,offer');
    await panel(p, 'charter');
    await fourWays(p, 'charter-claimed');
    await panel(p, 'trial');
    await fourWays(p, 'trial');
    await panel(p, 'balances');
    await p.getByTestId('contracts').scrollIntoViewIfNeeded();
    await fourWays(p, 'contract-offer');
    await p.close();

    p = await at('claimed,peaceful');
    await panel(p, 'trial');
    await fourWays(p, 'trial-muster');
    await p.close();

    p = await at('sealed');
    await p.getByTestId('era-card').waitFor({ timeout: 60_000 });
    await fourWays(p, 'era-card');
    await p.getByTestId('era-card-board').click();
    await fourWays(p, 'charter-sealed');
    await panel(p, 'chronicle');
    await fourWays(p, 'chronicle-chapter');
    await panel(p, null);
    // A district drawn beside the Town Hall, then its book.
    await p.evaluate(() => window.__qoti.setLens('ledger'));
    await p.getByTestId('tool-district').click();
    const hall = await p.evaluate(() => {
      const b = window.__qoti.mirror().buildings.get(window.__qoti.buildingsOf('town-hall')[0]);
      window.__qoti.focusTile(b.x, b.z, 18);
      return [b.x, b.z];
    });
    await p.waitForTimeout(1500);
    const spot = (dx, dz) =>
      p.evaluate(([x, z]) => window.__qoti.screenOf(x, z), [hall[0] + dx, hall[1] + dz]);
    const a = await spot(-3, -3);
    const b = await spot(3, 3);
    await p.mouse.move(a.x, a.y);
    await p.mouse.down();
    await p.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 });
    await p.mouse.move(b.x, b.y, { steps: 4 });
    await p.mouse.up();
    await p.waitForTimeout(1500);
    await fourWays(p, 'district-brush');
    await panel(p, 'districts');
    await fourWays(p, 'districts-book');
    await p.close();

    // The smoke overlay over a steam mill at work, on the grown Town (the village above has no engine).
    p = await page([1250, 800]);
    await p.goto(`${opts.base}/?debug&clean&quality=${opts.quality}&noguide&fixture=town`);
    await live(p);
    await eraCardAway(p);
    await p
      .getByTestId('speed-0')
      .click()
      .catch(() => {});
    await p.evaluate(() => {
      const b = window.__qoti.mirror().buildings.get(window.__qoti.buildingsOf('steam-mill')[0]);
      window.__qoti.setHour(12);
      window.__qoti.focusTile(b.x, b.z, 40);
    });
    for (const lens of ['ledger', 'hearth']) {
      await p.evaluate((l) => window.__qoti.setLens(l), lens);
      await p.evaluate(() => (window.__qoti.ui().overlay.value = 'smoke'));
      await p.waitForTimeout(6000);
      await save(p, `town-smoke-${lens}`);
    }
    await p.close();
  },

  async stills() {
    // A wide frame on the High preset, the menu hidden, each frame given time to develop; then a
    // WebP small enough to ship (the browser encodes it, so nothing more needs installing).
    for (const light of ['day', 'dusk']) {
      // (Asked for calm motion, the camera holds still, and the picture develops.)
      const p = await page([1920, 1080], { reducedMotion: 'reduce' });
      // (And told that nobody is looking, the room sends the village no turns, so it holds still. A machine
      // without a GPU takes longer over one sample than a town takes to change something.)
      await p.addInitScript(() =>
        Object.defineProperty(document, 'visibilityState', { get: () => 'hidden' }),
      );
      await p.goto(`${opts.base}/?debug&refine=all&backdrop=live&titleLight=${light}&quality=high`);
      await p.locator('.title-backdrop[data-backdrop="live"]').waitFor({ timeout: 180_000 });
      await p.addStyleTag({
        content: '.tf-surface, .tf-hillock, .title-still { visibility: hidden !important; }',
      });
      await developed(p, () => window.__qotiBackdropStats());
      await intoTheTree(p, light, [1600, 900], 0.63);
      await p.close();
    }
  },
  async kinds() {
    for (const [lean, k] of Object.entries(KINDS)) {
      const p = await page([1152, 864]);
      const look = `&season=${k.season}&day=${k.day}&weather=clear`;
      await p.goto(`${opts.base}/?debug&quality=high&noguide&fixedres&refine=all${look}`);
      await p.getByTestId('open-file').setInputFiles(join(root, `tools/shots/towns/${lean}.qoti`));
      await p.getByTestId('open-imported-solo').click({ timeout: 60_000 });
      await live(p);
      await p.evaluate(() => window.__qoti.submit({ t: 'time.setSpeed', speed: 0 }));
      await p.addStyleTag({ content: '.game-ui, .debug-overlay { display: none !important; }' });
      await p.evaluate(lay, { spec: k.lay, allLamps: !!k.allLamps });
      await p.evaluate(
        ([hour, view]) => {
          const q = window.__qoti;
          // Photo mode lets the camera lower than play does, so the hills stand behind the town.
          q.ui().photo.value = true;
          q.setHour(hour);
          q.view({ ...q.view(), ...view });
        },
        [k.hour, k.view],
      );
      await developed(p);
      await intoTheTree(p, lean, [960, 720], 0.74);
      await p.close();
    }
  },
};

/** Waits until the still view has gathered every sample it is going to (minutes, without a GPU). */
async function developed(p, stats = () => window.__qoti.stats()) {
  let last = -1;
  for (let same = 0; same < 3;) {
    await p.waitForTimeout(1000);
    const s = await p.evaluate(stats);
    const done = s.mode === 'idle' && s.sampleGoal > 0 && s.samples >= s.sampleGoal;
    same = done && s.stillRenders === last ? same + 1 : 0;
    last = s.stillRenders;
  }
}

/** The page as a WebP small enough to ship (the browser encodes it, so nothing more needs installing). */
async function intoTheTree(p, name, [w, h], quality) {
  const png = await p.screenshot({ type: 'png' });
  const webp = await p.evaluate(
    async ([b64, cw, ch, q]) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = cw;
      c.height = ch;
      const g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, 0, 0, cw, ch);
      return c.toDataURL('image/webp', q).split(',')[1];
    },
    [png.toString('base64'), w, h, quality],
  );
  const file = join(root, 'apps/client/src/app/title/stills', `${name}.webp`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, Buffer.from(webp, 'base64'));
  console.log(`  ${file} (${Math.round(Buffer.from(webp, 'base64').length / 1024)} KB)`);
}

for (const s of opts.scenes) {
  console.log(`${s}: ${SCENES[s]}`);
  await run[s]();
}
await browser.close();
