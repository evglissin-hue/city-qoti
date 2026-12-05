// P6D: the water's cameras, the same ones before and after: the opening camera, the river at 20
// tiles and close, a bridge, a pond.
//   QOTI_CLIENT_PORT=5311 QOTI_CHROMIUM=/opt/pw-browsers/chromium node apps/client/e2e/p6d-shots.mjs <prefix> [query] [hours] [scenes] [quality]
// saves docs/build/screenshots/<prefix>-<scene>-<hour>.jpg (QOTI_OUT for another folder).
import { chromium } from '@playwright/test';
const [
  prefix = 'p6d-before',
  query = 'season=summer&day=3&weather=clear',
  hours = '11',
  scenes = 'open,river,close,bridge,pond',
  quality = 'medium',
] = process.argv.slice(2);
const port = process.env.QOTI_CLIENT_PORT ?? 5173;
const out = process.env.QOTI_OUT ?? 'docs/build/screenshots';
const wait = Number(process.env.QOTI_WAIT ?? 9000);
const browser = await chromium.launch({
  executablePath: process.env.QOTI_CHROMIUM,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
page.on('pageerror', (e) => console.log('pageerror', e.message));
page.on('console', (m) => {
  if (m.type() === 'error') console.log('console.error', m.text().slice(0, 900));
});
await page.goto(`http://localhost:${port}/?debug&fixture=grown&quality=${quality}&${query}`);
await page.waitForFunction(() => window.__qoti?.grownInfo?.(), null, { timeout: 180000 });
await page.waitForTimeout(8000);
await page.addStyleTag({ content: '.game-ui { display: none !important; }' });
// The spots, found in the valley itself so the cameras hold if the fixture moves.
const spots = await page.evaluate(() => {
  const m = window.__qoti.mirror();
  const L = m.layers;
  const N = m.size;
  const [x0, z0, x1, z1] = m.meta.startArea;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const nearest = (ok) => {
    let best = null;
    let bd = Infinity;
    for (let z = 2; z < N - 2; z++)
      for (let x = 2; x < N - 2; x++) {
        if (!ok(z * N + x, x, z)) continue;
        const d = (x - cx) ** 2 + (z - cz) ** 2;
        if (d < bd) {
          bd = d;
          best = [x + 0.5, z + 0.5];
        }
      }
    return best;
  };
  const kinds = {};
  for (let i = 0; i < N * N; i++) if (L.water[i]) kinds[L.water[i]] = (kinds[L.water[i]] ?? 0) + 1;
  // Mid-river: the deep channel, nearest the start.
  const river = nearest((i) => L.water[i] === 2 && L.water[i - 1] && L.water[i + 1]);
  // A bridge and a pond, painted in this client's Mirror only (the grown fixture has neither): a road
  // across the river eight tiles downstream, and a pond in the nearest open grass.
  const q = window.__qoti;
  let roadKind = 1;
  for (let i = 0; i < N * N; i++)
    if (L.road[i]) {
      roadKind = L.road[i];
      break;
    }
  const bz = Math.floor(river[1]) + 8;
  let bx0 = Math.floor(river[0]);
  let bx1 = bx0;
  for (let x = bx0 - 6; x <= bx0 + 6; x++)
    if (L.water[bz * N + x]) {
      bx0 = Math.min(bx0, x);
      bx1 = Math.max(bx1, x);
    }
  q.paintLayer('road', bx0 - 2, bz, bx1 + 2, bz, roadKind);
  const bridge = [(bx0 + bx1 + 1) / 2, bz + 0.5];
  const pond = nearest((i, x, z) => {
    for (let dz = -3; dz <= 3; dz++)
      for (let dx = -4; dx <= 4; dx++) {
        const j = i + dz * N + dx;
        const inner = Math.abs(dx) <= 2 && Math.abs(dz) <= 1;
        if (
          L.height[j] > 1 ||
          L.occupant[j] ||
          L.road[j] ||
          L.water[j] ||
          L.fieldOwner?.[j] ||
          (inner && L.tree[j])
        )
          return false;
      }
    return true;
  });
  if (pond) {
    const px = Math.floor(pond[0]);
    const pz = Math.floor(pond[1]);
    const inPond = (x, z) => ((x - px) / 2.6) ** 2 + ((z - pz) / 1.6) ** 2 <= 1;
    const cur = (name) => (x, z) => L[name][z * N + x];
    q.paintLayer('water', px - 3, pz - 2, px + 3, pz + 2, (x, z) => (inPond(x, z) ? 3 : cur('water')(x, z)));
    q.paintLayer('terrain', px - 3, pz - 2, px + 3, pz + 2, (x, z) =>
      inPond(x, z) ? 3 : cur('terrain')(x, z),
    );
    q.paintLayer('height', px - 3, pz - 2, px + 3, pz + 2, (x, z) =>
      inPond(x, z) ? 0 : cur('height')(x, z),
    );
  }
  // Trees by the water (this client's Mirror only): a broken row on the river's far bank and a
  // few behind the pond, so the shots show what the water does with them.
  const dry = (x, z) => !L.water[z * N + x] && !L.occupant[z * N + x] && !L.road[z * N + x];
  const rx = Math.floor(river[0]);
  const rz = Math.floor(river[1]);
  q.paintLayer('tree', rx - 6, rz - 9, rx - 3, rz + 6, (x, z) => {
    const h = (x * 7 + z * 13) % 5;
    const bank = L.water[z * N + x + 2] || L.water[z * N + x + 3];
    return dry(x, z) && bank && h < 2 ? 3 : L.tree[z * N + x];
  });
  if (pond) {
    const px = Math.floor(pond[0]);
    const pz = Math.floor(pond[1]);
    q.paintLayer('tree', px - 4, pz - 4, px + 4, pz - 3, (x, z) =>
      dry(x, z) && (x * 5 + z * 3) % 3 === 0 ? 3 : L.tree[z * N + x],
    );
  }
  return { start: [cx, cz], river, bridge, pond, kinds, flow: m.meta.flow };
});
console.log(JSON.stringify(spots));
const cams = {
  // [x, z, dist, turn, tilt down from the steepest view]
  river: spots.river && [...spots.river, 20, 0, -0.45],
  close: spots.river && [spots.river[0], spots.river[1] + 2, 11, 0.5, -1],
  bridge: spots.bridge && [...spots.bridge, 13, 0.9, -1],
  pond: spots.pond && [...spots.pond, 10, -0.75, -1],
};
let turned = 0;
for (const scene of scenes.split(',')) {
  if (scene !== 'open' && !cams[scene]) {
    console.log('no spot for', scene);
    continue;
  }
  if (scene !== 'open') {
    // look's turn and tilt are relative: undo the last turn, tilt up to the stop, then down.
    const c = cams[scene];
    await page.evaluate(
      ([v, back]) => {
        window.__qoti.look(v[0], v[1], v[2], v[3] - back, 5);
        window.__qoti.look(v[0], v[1], v[2], 0, v[4]);
      },
      [c, turned],
    );
    turned = c[3];
  }
  for (const hour of hours.split(',')) {
    await page.evaluate((h) => window.__qoti.setHour(Number(h)), hour);
    await page.waitForTimeout(wait);
    const file = `${out}/${prefix}-${scene}-${Math.round(Number(hour))}.jpg`;
    await page.screenshot({ path: file, type: 'jpeg', quality: 82 });
    console.log(file, JSON.stringify(await page.evaluate(() => window.__qoti.stats())).slice(0, 200));
  }
}
await browser.close();
