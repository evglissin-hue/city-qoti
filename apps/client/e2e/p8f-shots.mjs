// P8F screenshot script (not a spec): old hedgerows, river banks and ponds in a fresh standard valley
// with a fixed seed, so a before and an after set match. Needs the dev server:
//   QOTI_CLIENT_PORT=5286 QOTI_RELAY_PORT=8896 npm run dev
//   QOTI_CLIENT_PORT=5286 node apps/client/e2e/p8f-shots.mjs <suffix> [scene ...]
// Saves docs/build/screenshots/p8f-<scene>-<suffix>.png (QOTI_OUT for another folder) at 1440 x 900
// and prints each scene's triangles and draws for the countryside, nature, water and terrain layers.
// Scenes: open70, open40, open22 (open country), bank22, bank11 (a river bank), pond (a pond dug by
// the start, a thin one beside it). Env: QOTI_SEED (p8f-hedges), QOTI_QUALITY (high), QOTI_WAIT (ms a
// shot), QOTI_CHROMIUM (the browser).
import { chromium } from '@playwright/test';

const port = Number(process.env.QOTI_CLIENT_PORT ?? 5286);
const out = process.env.QOTI_OUT ?? 'docs/build/screenshots';
const seed = process.env.QOTI_SEED ?? 'p8f-hedges';
const quality = process.env.QOTI_QUALITY ?? 'high';
const wait = Number(process.env.QOTI_WAIT ?? 9000);
const [suffix = 'after', ...only] = process.argv.slice(2);

const browser = await chromium.launch({
  executablePath: process.env.QOTI_CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
if (process.env.QOTI_KINDS) await page.addInitScript(() => (window.__p8fKinds = true));
page.on('pageerror', (e) => console.log('pageerror:', e.message));
page.on('console', (m) => m.type() === 'error' && console.log('console:', m.text().slice(0, 400)));
await page.goto(
  `http://localhost:${port}/?debug&quality=${quality}&noguide&fixedres&season=summer&day=3&weather=clear`,
);
await page.getByTestId('new-solo').click();
await page.locator('.tf-more-options summary').click();
await page.getByTestId('seed').fill(seed);
await page.getByTestId('found-valley').click();
await page.waitForFunction(() => window.__qoti?.status() === 'live', null, { timeout: 240000 });
await page.waitForTimeout(2000);
for (const name of ['Done', 'Close', 'Later']) {
  const b = page.getByRole('button', { name, exact: true });
  if (await b.count())
    await b
      .first()
      .click()
      .catch(() => {});
}
await page.evaluate(() => window.__qoti.submit({ t: 'time.setSpeed', speed: 0 }));
await page.addStyleTag({ content: '.game-ui { display: none !important; }' });

// The spots, from the map alone (the sim is the same before and after): open country is the
// grassiest stretch 26 to 44 tiles from the start; the bank is the river's grassy bank nearest the
// start, out of its clear band; the pond is dug where the sim allows, just outside the start area.
const spots = await page.evaluate(() => {
  const m = window.__qoti.mirror();
  const N = m.size;
  const L = m.layers;
  const [x0, z0, x1, z1] = m.meta.startArea;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const at = (x, z) => z * N + x;
  const open = (x, z) =>
    x >= 0 &&
    z >= 0 &&
    x < N &&
    z < N &&
    (L.terrain[at(x, z)] === 0 || L.terrain[at(x, z)] === 1) &&
    !L.water[at(x, z)];
  let best = -1;
  let country = [cx + 30, cz];
  for (let z = 12; z < N - 12; z += 2)
    for (let x = 12; x < N - 12; x += 2) {
      const d = Math.hypot(x - cx, z - cz);
      if (d < 26 || d > 44) continue;
      let n = 0;
      for (let dz = -14; dz <= 14; dz += 2)
        for (let dx = -14; dx <= 14; dx += 2) if (open(x + dx, z + dz)) n++;
      if (n > best) {
        best = n;
        country = [x, z];
      }
    }
  let bank = null;
  let near = Infinity;
  for (let z = 4; z < N - 4; z++)
    for (let x = 4; x < N - 4; x++) {
      const w = L.water[at(x, z)];
      if (w !== 1 && w !== 2) continue;
      if (x > x0 - 8 && x < x1 + 8 && z > z0 - 8 && z < z1 + 8) continue;
      let grass = 0;
      for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) if (open(x + dx, z + dz)) grass++;
      if (grass < 14) continue;
      const d = Math.hypot(x - cx, z - cz);
      if (d < near) {
        near = d;
        bank = [x, z];
      }
    }
  return { center: [cx, cz], country, bank, start: [x0, z0, x1, z1] };
});
console.log(JSON.stringify(spots));

/** Digs a pond (a box) and a thin pond (a one-tile-wide line) where the sim takes them. */
async function digPonds() {
  return page.evaluate(async ([x0, z0, x1, z1]) => {
    const q = window.__qoti;
    const m = q.mirror();
    const N = m.size;
    const L = m.layers;
    const ok = (x, z) => {
      const i = z * N + x;
      return (
        x > 0 &&
        z > 0 &&
        x < N - 1 &&
        z < N - 1 &&
        (L.terrain[i] === 0 || L.terrain[i] === 1) &&
        L.height[i] <= 1 &&
        L.fertility[i] >= 22 &&
        !L.water[i] &&
        !L.road[i] &&
        !L.occupant[i] &&
        !L.tree[i] &&
        m.parcelUnlocked(x, z)
      );
    };
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    // A box of 5 by 4 and, two tiles off its side, a line of 1 by 5: try spots ringing the start.
    for (let r = 1; r < 24; r++)
      for (let dz = -r; dz <= r; dz++)
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const bx = (dx < 0 ? x0 : x1) + dx;
          const bz = (dz < 0 ? z0 : z1) + dz;
          const box = [];
          const line = [];
          for (let z = 0; z < 4; z++) for (let x = 0; x < 5; x++) box.push([bx + x, bz + z]);
          for (let x = 0; x < 5; x++) line.push([bx + x, bz + 6]);
          if (![...box, ...line].every(([x, z]) => ok(x, z))) continue;
          // Ground round them stays land (no joining the river).
          let clear = true;
          for (let z = bz - 2; z <= bz + 8 && clear; z++)
            for (let x = bx - 2; x <= bx + 6 && clear; x++)
              if (L.water[z * N + x] || L.occupant[z * N + x]) clear = false;
          if (!clear) continue;
          q.submit({ t: 'terrain.pond', tiles: box });
          q.submit({ t: 'terrain.pond', tiles: line });
          for (let k = 0; k < 20 && q.waterAt(bx + 2, bz + 6) !== 3; k++) await sleep(250);
          if (q.waterAt(bx + 1, bz + 1) === 3)
            return { box: [bx, bz], line: q.waterAt(bx + 2, bz + 6) === 3 };
        }
    return null;
  }, spots.start);
}

// scene: [where, distance, pitch (degrees), yaw (radians)].
const views = {
  open70: ['country', 70, 48, 0],
  open40: ['country', 40, 45, 0],
  open22: ['country', 22, 40, 0],
  bank22: ['bank', 22, 40, 0.6],
  bank11: ['bank', 11, 32, 0.6],
  pond: ['pond', 12, 38, 0.3],
};
const list = only.length ? only : Object.keys(views);
if (list.includes('pond')) {
  const pond = await digPonds();
  console.log('pond', JSON.stringify(pond));
  if (pond) spots.pond = [pond.box[0] + 2.5, pond.box[1] + 3.5];
  await page.evaluate(() => window.__qoti.submit({ t: 'time.setSpeed', speed: 0 }));
}
for (const scene of list) {
  const [where, d, pitch, yaw] = views[scene];
  const spot = spots[where];
  if (!spot) {
    console.log(scene, 'no spot');
    continue;
  }
  await page.evaluate(
    ([at, dist, p, y]) => {
      const q = window.__qoti;
      q.setHour(11);
      const r = q.renderer();
      r.focus(at[0] + 0.5, at[1] + 0.5, dist);
      r.rig.goal.pitch = (p * Math.PI) / 180;
      r.rig.goal.yaw = y;
      r.rig.snap();
      r.invalidate();
    },
    [spot, d, pitch, yaw],
  );
  await page.waitForTimeout(wait);
  // Triangles and draws per layer, each layer drawn alone into a small target (as `layerTriangles`).
  const cost = await page.evaluate(() => {
    const r = window.__qoti.renderer();
    const { three, scene, camera } = r;
    const roots = scene.children.filter((c) => c.name.startsWith('layer:'));
    const shown = roots.map((c) => c.visible);
    const auto = three.info.autoReset;
    const shadow = three.shadowMap.autoUpdate;
    three.info.autoReset = false;
    three.shadowMap.autoUpdate = false;
    const res = {};
    try {
      for (const root of roots) {
        const id = root.name.slice('layer:'.length);
        if (!['countryside', 'nature', 'water', 'terrain'].includes(id)) continue;
        roots.forEach((c) => (c.visible = c === root));
        three.info.reset();
        three.render(scene, camera);
        res[id] = { tris: three.info.render.triangles, draws: three.info.render.calls };
        if (id === 'nature' && window.__p8fKinds) {
          // Each kind's whole stock (before culling), named where the mesh is (else tris per instance).
          const kinds = [];
          root.traverse((o) => {
            if (!o.isInstancedMesh || !o.visible || !o.count) return;
            const g = o.geometry;
            const each = (g.index ? g.index.count : g.attributes.position.count) / 3;
            kinds.push([o.name || each, o.count, each * o.count]);
          });
          res.kinds = kinds.sort((a, b) => b[2] - a[2]);
        }
      }
    } finally {
      roots.forEach((c, i) => (c.visible = shown[i]));
      three.info.autoReset = auto;
      three.shadowMap.autoUpdate = shadow;
      r.invalidate();
    }
    return res;
  });
  await page.waitForTimeout(1500);
  console.log(scene, JSON.stringify(spot), JSON.stringify(cost));
  await page.screenshot({ path: `${out}/p8f-${scene}-${suffix}.png` });
}
await browser.close();
