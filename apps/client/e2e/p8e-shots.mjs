// P8E roads screenshot script (not a spec). Opens the village fixture live, paints a flat patch of
// road scenes into this client's Mirror only (the sim never sees it, as the roads showcase), and
// shoots each scene at 16 and at 9 tiles:
//   QOTI_CLIENT_PORT=5285 node apps/client/e2e/p8e-shots.mjs <outDir> <suffix> [scene ...]
// Saves <outDir>/p8e-<scene>-<dist>-<suffix>.png. Env: QOTI_QUALITY (medium), QOTI_WAIT (ms a shot),
// QOTI_CHROMIUM (the browser), QOTI_HOUR (11).
import { chromium } from '@playwright/test';

const port = Number(process.env.QOTI_CLIENT_PORT ?? 5285);
const [out = 'docs/build/screenshots', suffix = 'after', ...only] = process.argv.slice(2);
const quality = process.env.QOTI_QUALITY ?? 'medium';
const hour = Number(process.env.QOTI_HOUR ?? 11);

// The patch: one character a tile. '.' grass, p path, l lane, s street. Upper case is the same road
// one level up; '^' is grass one level up (the slope scene's terrace).
const MAP = [
  '................................................',
  '.llllll.......pppp.........llllllllll...........',
  '......l.......p..p.............p................',
  '......l.......p..pppp..........p.......lll......',
  '......llllll.....p.............p.........l......',
  '...........ll....p.......................l......',
  '............ll...........................lppp...',
  '.............l..................l...........p...',
  '.................pppp...........l...........p...',
  '..ssssss............p...........l...............',
  '..s....s............pp.....lllllllllll..........',
  '..s....s.............p..........l...............',
  '..ssssssssss.........ppp........l...............',
  '.......s................................^^^^^^^^',
  '.......s......ssss.....llll.............^^^^^^^^',
  '.......s......s..s.....l..l.............^^^LLL^^',
  '..............s..s.....l..llll..........^^^L^^^^',
  '..............ssss.....l.....l..........^^^L^^^^',
  '.......................llll..l..........^^PPP^^^',
  '..........................l..l..........^^P^^^^^',
  '..........................llll.........llll.....',
  '.........................................p......',
  '.........................................pp.....',
  '................................................',
];
const W = MAP[0].length;
const H = MAP.length;

// Scene centers in patch tiles (x, z) and a turn for the camera.
const SCENES = {
  bends: [8, 4],
  jog: [12, 6],
  path: [17, 4],
  tee: [31, 3],
  crossing: [32, 10],
  street: [6, 10],
  square: [16, 15],
  loop: [26, 17],
  mixed: [42, 5],
  slope: [43, 17],
  zigzag: [20, 10],
};

const browser = await chromium.launch({
  executablePath: process.env.QOTI_CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on('pageerror', (e) => console.log('pageerror:', e.message));
page.on('console', (m) => m.type() === 'error' && console.log('console:', m.text()));
await page.route('**/api/**', (r) => r.abort());
await page.goto(
  `http://localhost:${port}/?debug&fixture=village&fixedres&quality=${quality}&season=summer&weather=clear`,
);
await page.waitForFunction(() => window.__qoti?.status() === 'live', null, { timeout: 240000 });
for (const name of ['Done', 'Close', 'Later']) {
  const b = page.getByRole('button', { name, exact: true });
  if (await b.count())
    await b
      .first()
      .click()
      .catch(() => {});
}
await page.evaluate(() => window.__qoti.submit({ t: 'time.setSpeed', speed: 0 }));

const origin = await page.evaluate(
  ({ MAP, W, H }) => {
    const m = window.__qoti.mirror();
    const L = m.layers;
    const N = 192;
    // A flat, empty patch (no buildings, no water) away from the edge.
    let at = null;
    let best = 1e9;
    for (let oz = 12; oz + H < N - 12 && !at; oz += 2)
      for (let ox = 12; ox + W < N - 12; ox += 2) {
        let ok = true;
        let lo = 99;
        let hi = 0;
        for (let z = oz - 1; ok && z <= oz + H; z++)
          for (let x = ox - 1; ok && x <= ox + W; x++) {
            const i = z * N + x;
            if (L.occupant[i] || L.water[i] || L.road[i] || (L.lot && L.lot[i])) ok = false;
            lo = Math.min(lo, L.height[i]);
            hi = Math.max(hi, L.height[i]);
          }
        if (ok && hi - lo < best) {
          best = hi - lo;
          at = [ox, oz];
          if (best === 0) break;
        }
      }
    if (!at) return null;
    const [ox, oz] = at;
    const h0 = L.height[oz * N + ox];
    const road = new Uint8Array(L.road);
    const height = new Uint8Array(L.height);
    const flags = new Uint8Array(L.flags);
    const tree = new Uint8Array(L.tree);
    const wear = new Uint8Array(L.wear);
    const terrain = new Uint8Array(L.terrain);
    const kinds = { p: 1, l: 2, s: 3 };
    for (let z = -1; z <= H; z++)
      for (let x = -1; x <= W; x++) {
        const i = (oz + z) * N + ox + x;
        const c = MAP[z]?.[x] ?? '.';
        road[i] = kinds[c.toLowerCase()] ?? 0;
        height[i] = h0 + (c === '^' || (c !== c.toLowerCase() && c !== '.') ? 1 : 0);
        tree[i] = 0;
        wear[i] = 0;
        terrain[i] = 0;
      }
    // Stairs as the sim sets them (wantsStairs): a path next to a road one level up, or a road
    // other than a path one level down.
    for (let z = -2; z <= H + 1; z++)
      for (let x = -2; x <= W + 1; x++) {
        const i = (oz + z) * N + ox + x;
        let want = false;
        if (road[i] === 1)
          for (const n of [i + 1, i - 1, i + N, i - N]) {
            if (!road[n]) continue;
            const dh = height[n] - height[i];
            if (dh === 1 || (dh === -1 && road[n] !== 1)) want = true;
          }
        flags[i] = want ? flags[i] | 8 : flags[i] & ~8;
      }
    const rect = [ox - 3, oz - 3, ox + W + 2, oz + H + 2];
    const patch = (layer, data) => {
      const w = rect[2] - rect[0] + 1;
      const o = new Uint8Array(w * (rect[3] - rect[1] + 1));
      for (let z = rect[1]; z <= rect[3]; z++)
        o.set(data.subarray(z * N + rect[0], z * N + rect[2] + 1), (z - rect[1]) * w);
      return { layer, rect, data: o };
    };
    m.apply({
      t: m.lastTurn.value,
      events: [],
      patches: [
        patch('road', road),
        patch('height', height),
        patch('flags', flags),
        patch('tree', tree),
        patch('wear', wear),
        patch('terrain', terrain),
      ],
    });
    return [ox, oz, best];
  },
  { MAP, W, H },
);
if (!origin) throw new Error('no open patch for the road scenes');
console.log('origin', JSON.stringify(origin));
await page.addStyleTag({ content: '.game > *:not(.viewport) { visibility: hidden !important; }' });
await page.waitForTimeout(Number(process.env.QOTI_SETTLE ?? 6000));

for (const [name, [sx, sz]] of Object.entries(SCENES)) {
  if (only.length && !only.includes(name)) continue;
  for (const dist of [16, 9]) {
    await page.evaluate(
      ([x, z, d, h]) => {
        window.__qoti.setHour(h);
        window.__qoti.look(x, z, d, 0, 0);
      },
      [origin[0] + sx + 0.5, origin[1] + sz + 0.5, dist, hour],
    );
    await page.waitForTimeout(Number(process.env.QOTI_WAIT ?? 4000));
    await page.screenshot({ path: `${out}/p8e-${name}-${dist}-${suffix}.png`, timeout: 240000 });
    console.log('saved', name, dist);
  }
}
await browser.close();
