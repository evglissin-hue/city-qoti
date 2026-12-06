// Layer cost (P5, a script, not a spec): the grown village at a scene, the sim held at 11:00, then the
// scene drawn with one layer shown at a time (the full canvas, each draw synced with a 1 px read),
// so a layer's own pixel and vertex cost reads beside its triangles. The shadow map is left alone.
// In the container's software renderer the milliseconds are the CPU doing the GPU's work: compare
// two builds or two layers, never read them as a laptop's. Needs the client dev server:
//   QOTI_CHROMIUM=/opt/pw-browsers/chromium QOTI_CLIENT_PORT=5255 node apps/client/e2e/layer-cost.mjs [scene]
// Scenes: street (12 tiles), village (70, the default), far120. Env: QOTI_QUALITY (medium), QOTI_REPS (3),
// QOTI_SETTLE (ms after the scene loads, 12000; then until no static layer changes).
import { chromium } from '@playwright/test';

const port = Number(process.env.QOTI_CLIENT_PORT ?? 5260);
const scene = process.argv[2] ?? 'village';
const dist = { street: 12, village: 70, far120: 120 }[scene];
if (!dist) throw new Error(`unknown scene ${scene}`);
const quality = process.env.QOTI_QUALITY ?? 'medium';
const reps = Number(process.env.QOTI_REPS ?? 3);
const browser = await chromium.launch({
  ...(process.env.QOTI_CHROMIUM ? { executablePath: process.env.QOTI_CHROMIUM } : {}),
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('pageerror', (e) => console.log('pageerror:', e.message));
await page.route('**/api/**', (r) => r.abort());
await page.goto(
  `http://localhost:${port}/?debug&fixture=grown&clean&quality=${quality}&fixedres&season=summer&day=3&weather=clear`,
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
const info = await page.evaluate(() => window.__qoti.grownInfo());
await page.evaluate(() => {
  window.__qoti.submit({ t: 'time.setSpeed', speed: 0 });
  window.__qoti.setHour(11);
});
await page.evaluate(([x, z, d]) => window.__qoti.look(x, z, d, 0, 0), [info.center[0], info.center[1], dist]);
await page.waitForTimeout(Number(process.env.QOTI_SETTLE ?? 12000));
// Until the valley has streamed in: the static revision unchanged over three looks.
for (let i = 0; i < 200; i++) {
  const revs = [];
  for (let k = 0; k < 3; k++)
    revs.push(
      await page.evaluate(
        () =>
          new Promise((res) => {
            let n = 0;
            const step = () =>
              ++n >= 3 ? res(window.__qoti.renderer()?.staticRevision ?? 0) : requestAnimationFrame(step);
            requestAnimationFrame(step);
          }),
      ),
    );
  if (revs[0] === revs[2]) break;
}
const out = await page.evaluate((reps) => {
  const r = window.__qoti.renderer();
  const { three, scene, camera } = r;
  const gl = three.getContext();
  const px = new Uint8Array(4);
  const roots = scene.children.filter((c) => c.name.startsWith('layer:'));
  const shown = roots.map((c) => c.visible);
  const autoShadow = three.shadowMap.autoUpdate;
  const autoReset = three.info.autoReset;
  three.shadowMap.autoUpdate = false;
  three.info.autoReset = false;
  // A warm draw (programs compiled), then `reps` timed draws, each synced with a 1 px read; the median.
  const time = () => {
    three.render(scene, camera);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const ms = [];
    let tris = 0;
    let calls = 0;
    for (let i = 0; i < reps; i++) {
      three.info.reset();
      const t0 = performance.now();
      three.render(scene, camera);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      ms.push(performance.now() - t0);
      tris = three.info.render.triangles;
      calls = three.info.render.calls;
    }
    ms.sort((a, b) => a - b);
    return { ms: Math.round(ms[Math.floor(ms.length / 2)]), tris, calls };
  };
  const res = {};
  try {
    res.all = time();
    for (const [i, root] of roots.entries()) {
      if (!shown[i]) continue;
      roots.forEach((c) => (c.visible = c === root));
      res[root.name.slice('layer:'.length)] = time();
    }
  } finally {
    roots.forEach((c, i) => (c.visible = shown[i]));
    three.shadowMap.autoUpdate = autoShadow;
    three.info.autoReset = autoReset;
    r.invalidate();
  }
  return res;
}, reps);
await browser.close();

console.log(`\n${scene}, ${quality}, 1440 x 900, software renderer (ratios only)\n`);
console.log('| Layer | ms (median) | Triangles | Draws |');
console.log('|---|---|---|---|');
for (const [id, v] of Object.entries(out).sort((a, b) => b[1].ms - a[1].ms)) {
  if (id !== 'all' && v.ms < 2 && v.tris < 1000) continue;
  console.log(`| ${id} | ${v.ms} | ${v.tris} | ${v.calls} |`);
}
console.log(`\nJSON ${JSON.stringify(out)}`);
