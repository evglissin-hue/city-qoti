// P6B: the countryside's cameras, the same before and after: the opening camera (untouched, as the
// game opens), the valley from 120 tiles, the land beyond the village from 40, and a hedge and a
// wall from 20 tiles and close (12 tiles at 30 degrees, the play camera's nearest).
//   QOTI_CLIENT_PORT=5296 QOTI_CHROMIUM=/opt/pw-browsers/chromium node apps/client/e2e/p6b-shots.mjs <prefix> [query] [hours] [scenes] [quality] [fixture]
// saves docs/build/screenshots/<prefix>-<scene>-<hour>.jpg (QOTI_OUT for another folder) and prints
// each frame's draws and triangles.
import { chromium } from '@playwright/test';
const [
  prefix = 'p6b-before-summer',
  query = 'season=summer&day=3&weather=clear',
  hours = '11',
  scenes = 'open,wide,land,hedge20,hedge,wall20,wall',
  quality = 'medium',
  fixture = 'grown',
] = process.argv.slice(2);
const port = process.env.QOTI_CLIENT_PORT ?? 5173;
const out = process.env.QOTI_OUT ?? 'docs/build/screenshots';
const wait = Number(process.env.QOTI_WAIT ?? 10000);
const browser = await chromium.launch({
  executablePath: process.env.QOTI_CHROMIUM,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
page.on('pageerror', (e) => console.log('pageerror', e.message));
page.on('console', (m) => {
  if (m.type() === 'error') console.log('console.error', m.text().slice(0, 600));
});
await page.goto(`http://localhost:${port}/?debug&fixture=${fixture}&quality=${quality}&${query}`);
await page.waitForFunction(() => window.__qoti?.mirror?.()?.meta?.startArea?.[2] > 0, null, {
  timeout: 120000,
});
await page.waitForTimeout(5000);
await page.waitForTimeout(8000);
await page.addStyleTag({ content: '.game-ui { display: none !important; }' });
// The spots, found in the valley itself: the village's middle, and the tile with the most hedge
// (and the most wall) standing within four tiles of it, nearest the village.
const spots = await page.evaluate(async () => {
  const m = window.__qoti.mirror();
  const N = m.size;
  const [x0, z0, x1, z1] = m.meta.startArea;
  const c = [(x0 + x1) / 2, (z0 + z1) / 2];
  const out = { center: c, hedge: [c[0] + 26, c[1] - 14], wall: [c[0] + 26, c[1] - 14] };
  let P, C;
  try {
    P = await import('/src/render/patchwork.ts');
    C = await import('/src/render/layers/countryside.ts');
  } catch {
    return out;
  }
  const none = new Set();
  const count = { hedge: new Uint8Array(N * N), wall: new Uint8Array(N * N) };
  for (let z = 0; z < N; z++)
    for (let x = 0; x < N; x++) {
      if (!C.pieceAllowed(m, x, z, none)) continue;
      for (const p of P.edgePieces(x, z)) {
        const kit = C.pieceKit(p);
        if (kit === 'hedgerow') count.hedge[z * N + x]++;
        if (kit === 'field-wall') count.wall[z * N + x]++;
      }
    }
  for (const kind of ['hedge', 'wall']) {
    let best = -1;
    for (let z = 8; z < N - 8; z++)
      for (let x = 8; x < N - 8; x++) {
        let n = 0;
        for (let dz = -4; dz <= 4; dz++)
          for (let dx = -4; dx <= 4; dx++) n += count[kind][(z + dz) * N + x + dx];
        const score = n - Math.hypot(x - c[0], z - c[1]) * 0.12;
        if (n > 0 && score > best) {
          best = score;
          out[kind] = [x, z];
        }
      }
  }
  return out;
});
// QOTI_SPOTS='{"hedge":[x,z],"wall":[x,z]}' pins the cameras (for the befores, which have no patchwork).
Object.assign(spots, JSON.parse(process.env.QOTI_SPOTS ?? '{}'));
console.log(JSON.stringify(spots));
// scene: [where, distance, pitch] (null leaves the opening camera alone).
const views = {
  open: null,
  wide: ['center', 120, 50],
  land: ['hedge', 40, 45],
  hedge20: ['hedge', 20, 45],
  hedge: ['hedge', 12, 30],
  wall20: ['wall', 20, 45],
  wall: ['wall', 12, 30],
};
for (const scene of scenes.split(',')) {
  const view = views[scene];
  for (const hour of hours.split(',')) {
    await page.evaluate(
      ([at, d, p, h]) => {
        const q = window.__qoti;
        q.setHour(+h);
        const r = q.renderer();
        if (at) {
          r.focus(at[0], at[1], d);
          r.rig.goal.pitch = (p * Math.PI) / 180;
          r.rig.goal.yaw = 0;
          r.rig.snap();
        }
        r.invalidate();
      },
      [view ? spots[view[0]] : null, view?.[1] ?? 0, view?.[2] ?? 0, hour],
    );
    await page.waitForTimeout(wait);
    const st = await page.evaluate(() => ({
      s: window.__qoti.stats(),
      l: window.__qoti.layerTriangles?.(),
    }));
    console.log(
      scene,
      hour,
      'draws',
      st.s?.drawCalls,
      'tris',
      st.s?.triangles,
      'mode',
      st.s?.mode,
      JSON.stringify(st.l),
    );
    await page.screenshot({ path: `${out}/${prefix}-${scene}-${hour}.jpg`, type: 'jpeg', quality: 82 });
  }
}
await browser.close();
