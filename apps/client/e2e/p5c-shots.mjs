// P5C: the ground's cameras, the same ones before and after: a garden bed, a field, a path through
// grass, a wall's foot, the river's bank and the village, close (the play camera's nearest: 12 tiles
// at 30 degrees) and mid (30 tiles at 45).
//   QOTI_CLIENT_PORT=5295 QOTI_CHROMIUM=/opt/pw-browsers/chromium node apps/client/e2e/p5c-shots.mjs <prefix> [query] [hours] [scenes] [quality]
// e.g. ... p5c-before-summer "season=summer&day=3&weather=clear" 11,18.6 garden,field medium
// saves docs/build/screenshots/<prefix>-<scene>-<close|mid>-<hour>.jpg (QOTI_OUT for another folder).
import { chromium } from '@playwright/test';
const [
  prefix = 'p5c-before-summer',
  query = 'season=summer&day=3&weather=clear',
  hours = '11',
  scenes = 'garden,field,path,wall,bank,village',
  quality = 'medium',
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
// A shader that fails to compile only logs: print it, or a layer can vanish unseen.
page.on('console', (m) => {
  if (m.type() === 'error') console.log('console.error', m.text().slice(0, 600));
});
await page.goto(`http://localhost:${port}/?debug&fixture=grown&quality=${quality}&${query}`);
await page.waitForFunction(() => window.__qoti?.grownInfo?.(), null, { timeout: 120000 });
await page.waitForTimeout(8000);
await page.addStyleTag({ content: '.game-ui { display: none !important; }' });
// The spots, found in the valley itself so the cameras hold if the fixture moves.
const spots = await page.evaluate(
  (cut) => {
    const q = window.__qoti;
    const m = q.mirror();
    const L = m.layers;
    const N = m.size;
    const of = (def) => [...m.buildings.values()].filter((b) => b.def === def);
    const bed = of('garden-bed')[0];
    // The field: the middle of the widest run of tended tiles, its crop painted in four bands (in this
    // client's Mirror only) so one shot shows every growth stage.
    let field = null;
    let most = 0;
    for (let z = 3; z < N - 3; z++)
      for (let x = 3; x < N - 3; x++) {
        let n = 0;
        for (let dz = -2; dz <= 2; dz++)
          for (let dx = -2; dx <= 2; dx++) if (L.fieldOwner?.[(z + dz) * N + x + dx]) n++;
        if (n > most) {
          most = n;
          field = [x, z];
        }
      }
    if (field) {
      // The run of tended tiles through the middle, north to south, cut into the four stages.
      let za = field[1];
      let zb = field[1];
      while (L.fieldOwner[(za - 1) * N + field[0]]) za--;
      while (L.fieldOwner[(zb + 1) * N + field[0]]) zb++;
      field[1] = (za + zb) / 2;
      q.paintLayer('crop', field[0] - 6, za, field[0] + 6, zb, (x, z) => {
        const band = Math.min(3, Math.floor(((z - za) * 4) / (zb - za + 1)));
        // The first band is sprouts in the growing seasons and a cut field after the harvest.
        return band === 0 && cut ? 0 : band * 64 + 20;
      });
    }
    // A wall's foot: an occupied tile with open ground for three tiles south of it and wall on both sides.
    const [sx0, sz0, sx1, sz1] = m.meta.startArea;
    let wall = null;
    let wd = Infinity;
    for (let z = 4; z < N - 6; z++)
      for (let x = 4; x < N - 4; x++) {
        const i = z * N + x;
        if (!L.occupant[i] || !L.occupant[i - 1] || !L.occupant[i + 1]) continue;
        let open = true;
        for (let dz = 1; dz <= 3 && open; dz++)
          for (let dx = -2; dx <= 2; dx++) {
            const j = i + dz * N + dx;
            if (L.occupant[j] || L.road[j] || L.water[j] || L.tree[j]) open = false;
          }
        const d = (x - (sx0 + sx1) / 2) ** 2 + (z - (sz0 + sz1) / 2) ** 2;
        if (open && d < wd) {
          wd = d;
          wall = [x, z + 1];
        }
      }
    // A road tile with open grass on both sides and no building within two tiles, nearest the start.
    const [x0, z0, x1, z1] = m.meta.startArea;
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    let path = null;
    let pd = Infinity;
    for (let z = 4; z < N - 4; z++)
      for (let x = 4; x < N - 4; x++) {
        if (!L.road[z * N + x]) continue;
        let clear = true;
        let open = 0;
        for (let dz = -2; dz <= 2 && clear; dz++)
          for (let dx = -2; dx <= 2; dx++) {
            const j = (z + dz) * N + x + dx;
            if (L.occupant[j] || L.water[j] || L.tree[j]) clear = false;
            else if (!L.road[j]) open++;
          }
        const d = (x - cx) ** 2 + (z - cz) ** 2;
        if (clear && open >= 14 && d < pd) {
          pd = d;
          path = [x, z];
        }
      }
    const g = q.grownInfo();
    return {
      garden: [bed.x + 1, bed.z + 1],
      field: field ?? g.center,
      path: path ?? g.center,
      wall: wall ?? g.center,
      bank: q.nearestWater(),
      village: [(x0 + x1) / 2, (z0 + z1) / 2],
    };
  },
  /autumn|winter/.test(query),
);
console.log(JSON.stringify(spots));
const views = [
  ['close', 12, 30],
  ['mid', 30, 45],
];
for (const scene of scenes.split(',')) {
  const at = spots[scene];
  for (const [vn, dist, pitch] of scene === 'village'
    ? [
        ['mid', 34, 45],
        ['open', 60, 45],
      ]
    : views) {
    for (const hour of hours.split(',')) {
      await page.evaluate(
        ([x, z, d, p, h]) => {
          const q = window.__qoti;
          q.setHour(+h);
          const r = q.renderer();
          r.focus(x, z, d);
          r.rig.goal.pitch = (p * Math.PI) / 180;
          r.rig.goal.yaw = 0;
          r.rig.snap();
          r.invalidate();
        },
        [at[0], at[1], dist, pitch, hour],
      );
      await page.waitForTimeout(wait);
      const st = await page.evaluate(() => ({
        s: window.__qoti.stats(),
        l: window.__qoti.layerTriangles?.(),
      }));
      console.log(
        scene,
        vn,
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
        path: `${out}/${prefix}-${scene}-${vn}-${hour}.jpg`,
        type: 'jpeg',
        quality: 82,
      });
    }
  }
}
await browser.close();
