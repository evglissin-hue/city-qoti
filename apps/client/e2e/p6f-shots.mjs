// P6F: the near ground's cameras, the same ones before and after: a lawn by a cottage, a meadow, a
// lane's verge, a woodland edge, a wall's foot, a flower bed and the high street's door, each at 12,
// 8 and 5 tiles with the play camera (P6C's curve lowers the view toward the horizon as it comes in).
//   QOTI_CLIENT_PORT=5395 QOTI_CHROMIUM=/opt/pw-browsers/chromium node apps/client/e2e/p6f-shots.mjs <prefix> [query] [hours] [scenes] [dists] [quality]
// e.g. ... p6f-before-summer "season=summer&day=3&weather=clear" 11,18.6 lawn,meadow 12,8,5 medium
// saves docs/build/screenshots/<prefix>-<scene>-<dist>-<hour>.jpg (QOTI_OUT for another folder).
import { chromium } from '@playwright/test';
const [
  prefix = 'p6f-before-summer',
  query = 'season=summer&day=3&weather=clear',
  hours = '11',
  scenes = 'lawn,meadow,verge,wood,wall',
  dists = '12,8,5',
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
// A shader that fails to compile only logs: print it, or a layer can vanish unseen.
page.on('console', (m) => {
  if (m.type() === 'error') console.log('console.error', m.text().slice(0, 900));
});
await page.goto(`http://localhost:${port}/?debug&fixture=grown&quality=${quality}&${query}`);
await page.waitForFunction(() => window.__qoti?.grownInfo?.(), null, { timeout: 240000 });
await page.waitForTimeout(8000);
await page.addStyleTag({ content: '.game-ui { display: none !important; }' });
// The spots, found in the valley itself so the cameras hold if the fixture moves.
const spots = await page.evaluate(() => {
  const q = window.__qoti;
  const m = q.mirror();
  const L = m.layers;
  const N = m.size;
  const [x0, z0, x1, z1] = m.meta.startArea;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const free = (j) => !L.occupant[j] && !L.road[j] && !L.water[j] && !L.tree[j];
  /** The tile nearest the start that passes `ok`, skipping those within `apart` tiles of `not`. */
  const nearest = (ok, not = [], apart = 0) => {
    let best = null;
    let bd = Infinity;
    for (let z = 6; z < N - 8; z++)
      for (let x = 6; x < N - 6; x++) {
        const d = (x - cx) ** 2 + (z - cz) ** 2;
        if (d >= bd || !ok(x, z)) continue;
        if (not.some((p) => p && Math.abs(p[0] - x) + Math.abs(p[1] - z) < apart)) continue;
        bd = d;
        best = [x, z];
      }
    return best;
  };
  const openSouth = (x, z, rows) => {
    for (let dz = 1; dz <= rows; dz++)
      for (let dx = -1; dx <= 1; dx++) if (!free((z + dz) * N + x + dx)) return false;
    return true;
  };
  // A wall with open ground for four tiles south of it (the camera stands south, looking north).
  const walled = (x, z) => {
    const i = z * N + x;
    return !!L.occupant[i] && !!L.occupant[i - 1] && !!L.occupant[i + 1] && openSouth(x, z, 3);
  };
  // The lawn: a home's wall with mown lawn in front; the wall's foot: another wall, on any ground.
  const lawnWall = nearest((x, z) => walled(x, z) && L.terrain[(z + 2) * N + x] === 0);
  const wallAt = nearest(walled, [lawnWall], 10) ?? lawnWall;
  // Open meadow: meadow terrain three tiles round, nothing on it.
  const meadow = nearest((x, z) => {
    for (let dz = -3; dz <= 3; dz++)
      for (let dx = -3; dx <= 3; dx++) {
        const j = (z + dz) * N + x + dx;
        if (L.terrain[j] !== 1 || !free(j)) return false;
      }
    return true;
  });
  // A path or a lane with open grass on both sides and no building within two tiles.
  const verge = nearest((x, z) => {
    const r = L.road[z * N + x];
    if (!r || r > 2) return false;
    let open = 0;
    for (let dz = -2; dz <= 2; dz++)
      for (let dx = -2; dx <= 2; dx++) {
        const j = (z + dz) * N + x + dx;
        if (L.occupant[j] || L.water[j] || L.tree[j]) return false;
        if (!L.road[j]) open++;
      }
    return open >= 14;
  });
  // A woodland edge: open ground with trees in the three rows north of it.
  const wood = nearest((x, z) => {
    if (!free(z * N + x) || !openSouth(x, z, 4)) return false;
    let trees = 0;
    for (let dz = 1; dz <= 3; dz++)
      for (let dx = -3; dx <= 3; dx++) if (L.tree[(z - dz) * N + x + dx]) trees++;
    return trees >= 9;
  });
  const g = q.grownInfo();
  // The flower bed nearest the start, and the high street's door (pots, window boxes, signs).
  let bed = null;
  let bd = Infinity;
  for (const d of m.decor.values()) {
    if (d.def !== 'flower-bed') continue;
    const dx = d.fx / 256 - cx;
    const dz = d.fz / 256 - cz;
    if (dx * dx + dz * dz < bd) {
      bd = dx * dx + dz * dz;
      bed = [d.fx / 256 - 0.5, d.fz / 256 - 0.5];
    }
  }
  return {
    bed: bed ?? g.center,
    // The master's street-level spot: a home's door with its pots and window boxes.
    home: q.p5eSpots?.()?.home ?? g.center,
    street: g.door ? [g.door.x, g.door.z] : g.center,
    lawn: lawnWall ? [lawnWall[0], lawnWall[1] + 2.2] : g.center,
    meadow: meadow ?? g.center,
    verge: verge ?? g.center,
    wood: wood ? [wood[0], wood[1] + 0.5] : g.center,
    wall: wallAt ? [wallAt[0], wallAt[1] + 0.8] : g.center,
  };
});
console.log(JSON.stringify(spots));
for (const scene of scenes.split(',')) {
  const at = spots[scene];
  for (const dist of dists.split(',').map(Number)) {
    for (const hour of hours.split(',')) {
      await page.evaluate(
        ([x, z, d, h]) => {
          const q = window.__qoti;
          q.setHour(+h);
          const r = q.renderer();
          r.focus(x, z, d);
          r.rig.goal.pitch = Math.PI / 4;
          r.rig.goal.yaw = 0;
          r.rig.snap();
          r.invalidate();
        },
        [at[0], at[1], dist, hour],
      );
      await page.waitForTimeout(wait);
      const st = await page.evaluate(() => ({
        s: window.__qoti.stats(),
        l: window.__qoti.layerTriangles?.(),
      }));
      console.log(
        scene,
        dist,
        hour,
        'draws',
        st.s?.drawCalls,
        'tris',
        st.s?.triangles,
        'mode',
        st.s?.mode,
        JSON.stringify(st.l),
      );
      await page.screenshot({
        path: `${out}/${prefix}-${scene}-${dist}-${hour}.jpg`,
        type: 'jpeg',
        quality: 82,
      });
    }
  }
}
await browser.close();
