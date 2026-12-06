// P6G numbers (a script, not a spec): draws, triangles and the figures' layers' own triangles in the
// grown village with the near level off and on, at 12, 8 and 5 tiles (Medium), and whether a resting
// view settles; then Low at the opening camera. Draws and triangles only: the container renders in software.
//   QOTI_CLIENT_PORT=5267 node apps/client/e2e/p6g-perf.mjs
// QOTI_CDP and QOTI_TAG attach the Medium part to a page a session left open (the sim at its hour, paused);
// QOTI_SPOT picks the place (street, sheep, cows, dog, door).
import { chromium } from '@playwright/test';

const base = `http://localhost:${process.env.QOTI_CLIENT_PORT ?? 5267}`;
const launch = () =>
  chromium.launch({
    executablePath: process.env.QOTI_CHROMIUM ?? '/opt/pw-browsers/chromium',
    args: [
      '--no-sandbox',
      '--enable-unsafe-swiftshader',
      '--use-angle=swiftshader',
      '--ignore-gpu-blocklist',
    ],
  });
const browser = process.env.QOTI_CDP ? await chromium.connectOverCDP(process.env.QOTI_CDP) : await launch();
const open = async (quality) => {
  const page = await (browser.contexts()[0] ?? (await browser.newContext())).newPage();
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.route('**/api/**', (r) => r.abort());
  await page.goto(
    `${base}/?debug&fixture=grown&clean&noguide&fixedres&quality=${quality}&season=summer&day=3&weather=clear`,
  );
  await page.waitForFunction(() => window.__qoti?.status() === 'live', null, { timeout: 240000 });
  return page;
};
const measure = async (page, wait = 6000) => {
  await page.waitForTimeout(wait);
  return page.evaluate(() => {
    const st = window.__qoti.stats();
    const lt = window.__qoti.layerTriangles() ?? {};
    const drawn = window.__qoti.renderer().layers.find((l) => l.id === 'agents').drawn;
    return {
      draws: st?.drawCalls,
      tris: st?.triangles,
      agents: lt.agents ?? 0,
      animals: lt.animals ?? 0,
      pets: lt.pets ?? 0,
      carts: lt.carts ?? 0,
      near: drawn.near,
      full: drawn.full,
      mode: st?.mode,
    };
  });
};
const rows = [];
if (!process.env.QOTI_LOW_ONLY) {
  const tag = `tag=${process.env.QOTI_TAG ?? 'new'}`;
  const page = process.env.QOTI_CDP
    ? browser
        .contexts()
        .flatMap((c) => c.pages())
        .find((p) => p.url().includes(tag))
    : await open('medium');
  const name = process.env.QOTI_SPOT ?? 'street';
  const spot = await page.evaluate((name) => {
    const q = window.__qoti;
    const f = q.p6gFolk();
    const s = { ...q.p6gSpots(), street: f ? [f[0], f[1]] : q.grownInfo().street, door: q.p5eSpots().home };
    return s[name];
  }, name);
  for (const dist of [12, 8, 5])
    for (const on of [false, true]) {
      await page.evaluate(
        ([x, z, d, on]) => {
          const r = window.__qoti.renderer();
          r.photo.setPhoto(true);
          r.rig.focus(x, z, d, ({ 12: 31, 8: 21.5, 5: 18 }[d] * Math.PI) / 180);
          r.rig.snap();
          window.__qoti.p6gNear(on);
        },
        [spot[0], spot[1], dist, on],
      );
      rows.push({ what: `medium, ${name} at ${dist}, near ${on ? 'on' : 'off'}`, ...(await measure(page)) });
    }
}
if (!process.env.QOTI_CDP || process.env.QOTI_LOW_ONLY) {
  const page = await open('low');
  rows.push({ what: 'low, opening camera', ...(await measure(page, 20000)) });
  await page.close();
}
console.log('| view | draws | triangles | agents | animals | pets | carts | near/full figures | mode |');
console.log('|---|---|---|---|---|---|---|---|---|');
for (const r of rows)
  console.log(
    `| ${r.what} | ${r.draws} | ${r.tris} | ${r.agents} | ${r.animals} | ${r.pets} | ${r.carts} | ${r.near}/${r.full} | ${r.mode} |`,
  );
if (process.env.QOTI_CDP) process.exit(0);
await browser.close();
