// P7I shots (a script, not a spec):
//   QOTI_CLIENT_PORT=5291 QOTI_RELAY_PORT=8891 npm run dev
//   QOTI_CLIENT_PORT=5291 node apps/client/e2e/p7i-shots.mjs [piles0|piles1|piles2|work1|done|all|beacon]
// Opens the grown fixture with a Village project under way (app/projectFixture.ts, `?project=`) and
// shoots the site from the same camera: 1366 x 768 JPEG into docs/build/screenshots/p7i-projects/.
import { chromium } from '@playwright/test';

const base = `http://localhost:${process.env.QOTI_CLIENT_PORT ?? 5291}`;
const out = process.env.QOTI_OUT ?? 'docs/build/screenshots/p7i-projects';
const mode = process.argv[2] ?? 'piles0';
const hour = Number(process.env.QOTI_HOUR ?? 12);
const distance = Number(process.env.QOTI_DISTANCE ?? 9);

const spec = mode === 'all' || mode === 'beacon' || mode === 'barn' ? 'all' : `sign:${mode}`;
const browser = await chromium.launch({
  executablePath:
    process.env.QOTI_CHROMIUM ??
    '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.log('pageerror:', e.message));
await page.route('**/api/**', (r) => r.abort());
const q = (fn, arg) => page.evaluate(fn, arg);

await page.goto(
  `${base}/?debug&clean&quality=${process.env.QOTI_QUALITY ?? 'medium'}&noguide&fixture=grown&weather=clear&project=${spec}`,
);
await page.waitForFunction(() => window.__qoti?.status() === 'live', null, { timeout: 480000 });
await page.waitForTimeout(1500);
await q(() => window.__qoti.submit({ t: 'time.setSpeed', speed: 0 }));
await q(() => {
  for (const [n, v] of [
    ['festivalCard', null],
    ['raidCard', null],
    ['almanac', null],
    ['edition', null],
    ['chapter', false],
    ['letter', null],
    ['rankUp', null],
    ['storyLetter', null],
    ['seasonCard', null],
  ])
    try {
      window.__qoti.setUi(n, v);
    } catch {
      /* none */
    }
});
await page.evaluate(() => {
  for (const b of document.querySelectorAll('button'))
    if (/Thank you|Back to it|Done/.test(b.textContent ?? '')) b.click();
});
await q((h) => window.__qoti.setHour(h), hour);
await page.addStyleTag({ content: '.game-ui { display: none !important; }' });
await page.waitForTimeout(500);

const where = await q(() => {
  const m = window.__qoti.mirror();
  const p = m.project.value;
  const done = m.projectsDone.value.map((d) => {
    const b = m.buildings.get(d.siteId);
    return { def: d.def, x: b?.x, z: b?.z };
  });
  return {
    p: p ? { def: p.def, stage: p.stage, x: p.x, z: p.z, workDay: p.workDay, vol: p.volunteers } : null,
    done,
  };
});
console.log(JSON.stringify(where));

/** One shot: the camera at (x, z), `dist` tiles out, at an absolute yaw and pitch (radians). */
async function shoot(
  name,
  x,
  z,
  dist,
  yaw = Number(process.env.QOTI_YAW ?? 0.5),
  pitch = Number(process.env.QOTI_PITCH ?? 0.95),
) {
  await q(
    ([x, z, dist, yaw, pitch, k]) => {
      const r = window.__qoti.renderer();
      // The view's focus sits above the middle of the screen (the toolbar below): look a little toward
      // the camera so the piece lands in the middle.
      r.focus(x + Math.sin(yaw) * k, z + Math.cos(yaw) * k, dist);
      r.rig.goal.yaw = yaw;
      r.rig.goal.pitch = pitch;
      r.rig.snap();
    },
    [x, z, dist, yaw, pitch, Number(process.env.QOTI_SHIFT ?? 2.5)],
  );
  await page.waitForTimeout(Number(process.env.QOTI_WAIT ?? 9000));
  console.log(
    JSON.stringify(
      await q(() => {
        const r = window.__qoti.renderer();
        return { view: { ...r.rig.view }, goal: { ...r.rig.goal } };
      }),
    ),
  );
  await page.screenshot({ path: `${out}/p7i-${name}.jpg`, type: 'jpeg', quality: 88 });
  console.log('shot', name);
}

if (mode === 'barn') {
  // The great barn alone, close and then wide enough to see it beside the cottages.
  const d = where.done.find((x) => x.def === 'barn-raising');
  if (d) {
    await shoot('finished-great-barn', d.x + 2, d.z + 1.5, 9);
    await shoot('great-barn-wide', d.x + 2, d.z + 1.5, 18);
  } else console.log('no barn');
} else if (mode === 'all' || mode === 'beacon') {
  const at = (def) => where.done.find((d) => d.def === def);
  for (const def of ['village-sign', 'bandstand', 'barn-raising', 'beacon']) {
    const d = at(def);
    if (d) await shoot(`finished-${def}`, d.x + 1, d.z + 1, mode === 'all' ? 8 : 6);
  }
  if (mode === 'beacon') {
    const d = at('beacon');
    await q(() => window.__qoti.festivalLive?.(true));
    await shoot('beacon-lit', d.x + 1, d.z + 1, 6);
  }
} else if (mode === 'done') {
  const d = where.done[0];
  await shoot('done', d.x + 1, d.z + 0.5, distance);
} else if (where.p) {
  // QOTI_YAW may list several yaws (radians): one shot each.
  const yaws = (process.env.QOTI_YAW ?? '0.5').split(',').map(Number);
  for (const yaw of yaws)
    await shoot(yaws.length > 1 ? `${mode}-y${yaw}` : mode, where.p.x + 0.5, where.p.z, distance, yaw);
}
await browser.close();
