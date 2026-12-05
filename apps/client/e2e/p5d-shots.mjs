// P5D: sky and light shots on the grown village: two cameras (open at 60 tiles, mid at 26) at the
// hours asked, in one weather, one page load (a scene a run is slow in software; this keeps the load).
//   QOTI_CLIENT_PORT=5291 QOTI_CHROMIUM=/opt/pw-browsers/chromium node apps/client/e2e/p5d-shots.mjs \
//     <prefix> <weather> <hours,...> [cams: open,mid] [quality: medium] [season: summer]
// saves docs/build/screenshots/p5d-<prefix>-<weather>-<cam>-<hour>.jpg and prints draws and triangles.
// QOTI_FRAMES=n (with one cam and hour) saves n frames 400 ms apart while the camera creeps (the
// meadow moving: its sway runs on the clock that stops at rest, so the camera has to move).
// QOTI_QUERY adds URL parameters (e.g. &wind=0.9, or &shower=15 for a rain day's shower end).
import { chromium } from '@playwright/test';
const [prefix, weather, hoursArg, camsArg = 'open,mid', quality = 'medium', season = 'summer'] =
  process.argv.slice(2);
const port = process.env.QOTI_CLIENT_PORT ?? 5173;
const frames = Number(process.env.QOTI_FRAMES ?? 0);
const browser = await chromium.launch({
  executablePath: process.env.QOTI_CHROMIUM,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
page.on('console', (m) => {
  if (m.type() === 'error') console.log('console error:', m.text().slice(0, 400));
});
await page.goto(
  `http://localhost:${port}/?debug&fixture=grown&quality=${quality}&season=${season}&day=3&weather=${weather}${process.env.QOTI_QUERY ?? ''}`,
);
await page.waitForFunction(() => window.__qoti?.grownInfo?.(), null, { timeout: 180000 });
await page.waitForTimeout(8000);
await page.addStyleTag({ content: '.game-ui { display: none !important; }' });
const g = await page.evaluate(() => window.__qoti.grownInfo());
const c = [(g.box[0] + g.box[2]) / 2, (g.box[1] + g.box[3]) / 2];
// [x, z, distance, turn, raise]: each shot pins the pitch at its lowest (30 degrees down; `look`'s
// tilt is relative and clamped), turns, then raises by `raise`, and undoes its turn after, so a
// camera is the same whatever was shot before it.
const CAMS = {
  open: [c[0], c[1], 60, 0, 0.35],
  mid: [c[0] + 6, c[1] + 4, 26, 0.7, 0.15],
  meadow: [c[0] - 18, c[1] + 10, 18, 0.3, 0.1],
  low: [c[0], c[1], 40, 2.6, 0],
  // Four quarter turns from the lowest pitch, to find the sun's side or the side opposite it.
  sky0: [c[0], c[1], 36, 0, 0],
  sky1: [c[0], c[1], 36, 1.57, 0],
  sky2: [c[0], c[1], 36, 3.14, 0],
  sky3: [c[0], c[1], 36, 4.71, 0],
};
for (const cam of camsArg.split(',')) {
  for (const hour of hoursArg.split(',')) {
    const [x, z, d, turn, tilt] = CAMS[cam];
    await page.evaluate(
      ([x, z, d, turn, tilt, h]) => {
        window.__qoti.setHour(+h);
        window.__qoti.look(x, z, d, turn, -5);
        window.__qoti.look(x, z, d, 0, tilt);
      },
      [x, z, d, turn, tilt, hour],
    );
    await page.waitForTimeout(14000);
    const st = await page.evaluate(() => window.__qoti.stats());
    console.log(prefix, weather, cam, hour, 'draws', st?.drawCalls, 'tris', st?.triangles, 'mode', st?.mode);
    const tag = `${quality === 'medium' ? '' : `-${quality}`}${season === 'summer' ? '' : `-${season}`}`;
    const base = `docs/build/screenshots/p5d-${prefix}-${weather}-${cam}-${hour}${tag}`;
    if (!frames) {
      await page.screenshot({ path: `${base}.jpg`, type: 'jpeg', quality: 82 });
      await page.evaluate(([x, z, d, turn]) => window.__qoti.look(x, z, d, -turn, 0), [x, z, d, turn]);
      continue;
    }
    for (let i = 0; i < frames; i++) {
      // A creep too small to see keeps the camera "moving"; the sway's clock is stepped by hand
      // (QOTI_STEP seconds a frame: software draws about a frame a second, each a tenth of a second).
      await page.evaluate(
        ([x, z, d, i, step]) => {
          // turn and tilt are relative to the view: none on a creep.
          window.__qoti.look(x + i * 0.002, z, d, 0, 0);
          if (window.__qotiEnv) window.__qotiEnv.staticTime.value = 100 + i * step;
        },
        [x, z, d, i, Number(process.env.QOTI_STEP ?? 1)],
      );
      await page.waitForTimeout(2500);
      await page.screenshot({ path: `${base}-f${i}.jpg`, type: 'jpeg', quality: 82 });
    }
    await page.evaluate(([x, z, d, turn]) => window.__qoti.look(x, z, d, -turn, 0), [x, z, d, turn]);
  }
}
await browser.close();
