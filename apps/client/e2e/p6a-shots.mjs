// P6A calmer world icons: shots and counts of the marks over the grown village (a script, not a spec).
//   QOTI_CLIENT_PORT=5263 QOTI_RELAY_PORT=8873 npm run dev
//   QOTI_PREFIX=p6a-before node apps/client/e2e/p6a-shots.mjs
// Runs the sim three game hours so the lasting troubles have held, then shoots the village's middle
// at 60, 30 and 12 tiles, by day and at dusk, and counts the signs and gap pins on screen.
// Env: QOTI_CLIENT_PORT, QOTI_OUT, QOTI_PREFIX, QOTI_CHROMIUM, QOTI_DISTS (comma list), QOTI_HOURS.
import { chromium } from '@playwright/test';
import { appendFileSync } from 'node:fs';

const port = Number(process.env.QOTI_CLIENT_PORT ?? 5263);
const out = process.env.QOTI_OUT ?? 'docs/build/screenshots';
const prefix = process.env.QOTI_PREFIX ?? 'p6a-after';
const dists = (process.env.QOTI_DISTS ?? '60,30,12').split(',').map(Number);
const hours = (process.env.QOTI_HOURS ?? '11,18.5').split(',').map(Number);
const browser = await chromium.launch({
  executablePath: process.env.QOTI_CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.log('pageerror:', e.message));
await page.route('**/api/**', (r) => r.abort());
await page.goto(`http://localhost:${port}/?debug&clean&quality=medium&noguide&fixture=grown`);
await page.waitForFunction(() => window.__qoti?.status() === 'live', null, { timeout: 240000 });
for (const name of ['Done', 'Close', 'Later', 'Back to it']) {
  const b = page.getByRole('button', { name, exact: true });
  if (await b.count())
    await b
      .first()
      .click({ timeout: 1500 })
      .catch(() => {});
}
// Run the sim on, with the canvas hidden so it runs fast, until the troubles have held.
await page.addStyleTag({ content: 'canvas{visibility:hidden!important}' }).then(async (tag) => {
  const start = await page.evaluate(() => window.__qoti.mirror().tick.value);
  await page.evaluate(() => window.__qoti.submit({ t: 'time.setSpeed', speed: 3 }));
  await page.waitForFunction((t) => window.__qoti.mirror().tick.value >= t, start + 3 * 200, {
    timeout: 600000,
  });
  await page.evaluate(() => window.__qoti.submit({ t: 'time.setSpeed', speed: 0 }));
  await tag.evaluate((el) => el.remove());
});
const spot = await page.evaluate(() => {
  const m = window.__qoti.mirror();
  let sx = 0;
  let sz = 0;
  let n = 0;
  for (const b of m.buildings.values()) {
    sx += b.x;
    sz += b.z;
    n++;
  }
  return [Math.round(sx / n), Math.round(sz / n)];
});
await page.addStyleTag({
  content: '.game-ui > *:not(.gap-layer):not([data-testid="gap-tags"]) { visibility: hidden !important; }',
});
// Marks on screen: soft sign sprites (alpha over a third) and gap pins that show.
const count = () =>
  page.evaluate(() => {
    let signs = 0;
    let groups = 0;
    const r = window.__qoti.renderer?.() ?? null;
    const scene = r?.scene ?? window.__qoti.scene?.();
    scene?.traverse((o) => {
      const u = o.material?.uniforms;
      if (!o.isMesh || !u?.uSoft || u.uSoft.value !== 1 || !o.visible) return;
      const a = o.geometry.getAttribute('iAlpha');
      const p = o.geometry.getAttribute('iPos');
      const n = o.geometry.instanceCount;
      let k = 0;
      // On screen only: a sign drawn past the frame's edge is no mark the player sees.
      for (let i = 0; i < n; i++)
        if (a.getX(i) > 0.3 && r?.project?.(p.getX(i), p.getY(i), p.getZ(i))?.onScreen) k++;
      if (o.userData.p6aCounts) groups += k;
      else signs += k;
    });
    const pins = [...document.querySelectorAll('.gap-anchor')].filter((el) => {
      const s = getComputedStyle(el);
      return s.visibility === 'visible' && Number(s.opacity) > 0.3;
    }).length;
    return { signs, counts: groups, pins, open: window.__qoti.mirror().gaps.value?.open.length ?? 0 };
  });
const rows = [];
for (const dist of dists) {
  for (const hour of hours) {
    await page.evaluate(
      ([h, s, d]) => {
        window.__qoti.setHour(h);
        window.__qoti.focusTile(s[0], s[1], d);
      },
      [hour, spot, dist],
    );
    await page.waitForTimeout(5000);
    const c = await count();
    const tag = hour < 15 ? 'day' : 'dusk';
    const file = `${out}/${prefix}-${dist}-${tag}.jpg`;
    await page.screenshot({ path: file, type: 'jpeg', quality: 82, timeout: 240000 });
    rows.push(`| ${prefix} | ${dist} | ${tag} | ${c.signs} | ${c.counts} | ${c.pins} of ${c.open} |`);
    console.log(rows.at(-1));
  }
}
appendFileSync(`${out}/p6a-counts.md`, rows.join('\n') + '\n');
await browser.close();
