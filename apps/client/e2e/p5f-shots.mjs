// P5F homes screenshots (a script, not a spec). Needs the client dev server:
//   QOTI_CLIENT_PORT=5291 QOTI_RELAY_PORT=8891 npm run dev
//   QOTI_PREFIX=p5f-before node apps/client/e2e/p5f-shots.mjs [scene ...]
// Scenes: summer (a cottage street close and mid, and a family's yard, at 8:00, 13:00, dusk and night), seasons (the street
// close at 13:00 in spring, autumn and winter, and autumn at dusk), lane (an old home beside a new
// one along the lane), wet (the street in the rain), stats (triangles and draws, street and opening camera).
// Env: QOTI_CLIENT_PORT, QOTI_OUT, QOTI_PREFIX, QOTI_CHROMIUM, QOTI_QUALITY.
import { chromium } from '@playwright/test';

const port = Number(process.env.QOTI_CLIENT_PORT ?? 5291);
const out = process.env.QOTI_OUT ?? 'docs/build/screenshots';
const prefix = process.env.QOTI_PREFIX ?? 'p5f-after';
const quality = process.env.QOTI_QUALITY ?? 'medium';
const scenes = process.argv.slice(2);
const browser = await chromium.launch({
  executablePath: process.env.QOTI_CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.log('pageerror:', e.message));
await page.route('**/api/**', (r) => r.abort());

async function open(query) {
  await page.goto(`http://localhost:${port}/?debug&clean&quality=${quality}&noguide&${query}`);
  await page.waitForFunction(() => window.__qoti?.status() === 'live', null, { timeout: 240000 });
  for (const name of ['Done', 'Close', 'Later', 'Back to it']) {
    const b = page.getByRole('button', { name, exact: true });
    if (await b.count())
      await b
        .first()
        .click({ timeout: 1500 })
        .catch(() => {});
  }
  await page.evaluate(() => {
    window.__qoti.submit({ t: 'time.setSpeed', speed: 0 });
    // Photo mode's free camera, so a close shot can come down to the doorsteps.
    window.__qoti.renderer().photo.setPhoto(true);
  });
  await page.addStyleTag({ content: '.game-ui { visibility: hidden !important; }' });
}
async function shot(name, wait = 5000) {
  await page.waitForTimeout(wait);
  const file = `${out}/${prefix}-${name}.jpg`;
  await page.screenshot({ path: file, type: 'jpeg', quality: 82, timeout: 240000 });
  console.log('shot', file);
}
/**
 * Cameras as views: [x, z, yaw (radians), pitch (degrees), distance]. The cottage street on the
 * grown fixture's west side (the lane at x 119), close (6) and mid (20), and an old row beside new.
 */
const CAMS = {
  close: [119.5, 62, 3.14, 18, 7],
  mid: [119.5, 74, 0.5, 30, 20],
  lane: [120.3, 76, -0.15, 22, 9],
  yard: [128, 64.5, 1.57, 30, 5],
  door: [133.4, 98.5, 1.2, 32, 4.5],
};
async function look(cam, hour) {
  if (cam === 'door') return lookAtDoor(hour);
  await page.evaluate(
    ([c, h]) => {
      window.__qoti.setHour(h);
      const [x, z, yaw, pitch, distance] = c;
      window.__qoti.renderer().rig.restoreView({ x, z, yaw, pitch: (pitch * Math.PI) / 180, distance });
    },
    [cam, hour],
  );
}
/**
 * A home's doorstep, close and low, from out in front of its door: the first home of `DOOR_HOMES`
 * with a piece at its door this season (the wreath, the pots), else the first of them.
 */
const DOOR_HOMES = [1222, 1139, 1250, 1249, 1186, 1110, 1065, 1064, 1018, 1017, 804, 863];
async function lookAtDoor(hour) {
  await page.evaluate(
    async ([homes, h]) => {
      window.__qoti.setHour(h);
      const kg = await import('/src/render/kitGeometry.ts');
      const r = window.__qoti.renderer();
      const d = r.layer('dressing');
      const m = window.__qoti.mirror();
      let pick = null;
      for (const id of homes) {
        const b = m.buildings.get(id);
        if (!b) continue;
        const door = d.placementsOf(id).find((p) => p.anchor === 'door');
        if (door || !pick) pick = { b, at: door ? door.at : [1, 0, 2] };
        if (door) break;
      }
      const M = kg.buildingMatrix(pick.b.def, pick.b.x, pick.b.z, pick.b.rot, 0);
      const e = M.elements;
      const x = e[0] * pick.at[0] + e[8] * pick.at[2] + e[12];
      const z = e[2] * pick.at[0] + e[10] * pick.at[2] + e[14];
      // The camera stands out in front of the door (the rig's yaw puts it on the far side of the
      // focus from where it looks: found by looking), a little to one side.
      const fx = -e[8];
      const fz = -e[10];
      r.rig.restoreView({ x, z, yaw: Math.atan2(fx, fz) + 0.45, pitch: (16 * Math.PI) / 180, distance: 3.4 });
    },
    [DOOR_HOMES, hour],
  );
}

const HOURS = [
  ['0800', 8],
  ['1300', 13],
  ['dusk', 19.75],
  ['night', 22.5],
  ['late', 23.75],
];

if (scenes.includes('summer')) {
  await open('fixture=grown&season=summer&day=3');
  for (const dist of ['close', 'mid', 'yard'])
    for (const [tag, h] of HOURS) {
      await look(CAMS[dist], h);
      await shot(`summer-${dist}-${tag}`);
    }
}
if (scenes.includes('seasons')) {
  for (const season of ['spring', 'autumn', 'winter']) {
    await open(`fixture=grown&season=${season}&day=3`);
    await look(CAMS.close, 13);
    await shot(`${season}-close-1300`);
    await look(CAMS.door, 13);
    await shot(`${season}-door-1300`);
    await look(CAMS.lane, 13);
    await shot(`${season}-lane-1300`);
    if (season === 'autumn') {
      await look(CAMS.close, 19.75);
      await shot(`${season}-close-dusk`);
    }
    if (season === 'winter') {
      await look(CAMS.mid, 21);
      await shot(`${season}-mid-evening`);
    }
  }
}
if (scenes.includes('lane')) {
  // Along the lane, older homes beside newer ones.
  await open('fixture=grown&season=summer&day=3');
  await look(CAMS.lane, 11);
  await shot('summer-lane-1100');
  await look(CAMS.door, 11);
  await shot('summer-door-1100');
}
if (scenes.includes('wet')) {
  await open('fixture=grown&season=summer&day=3&weather=rain');
  await look(CAMS.close, 11);
  await shot('rain-close-1100', 9000);
  await look(CAMS.door, 11);
  await shot('rain-door-1100');
}
if (scenes.includes('yard')) {
  await open('fixture=grown&season=summer&day=3');
  for (const [tag, h] of HOURS) {
    await look(CAMS.yard, h);
    await shot(`summer-yard-${tag}`);
  }
}
if (scenes.includes('doors')) {
  // The doorstep through the year (and the wet): QOTI_SEASONS, default all four.
  for (const season of (process.env.QOTI_SEASONS ?? 'spring,summer,autumn,winter').split(',')) {
    await open(`fixture=grown&season=${season}&day=3`);
    await look(CAMS.door, 13);
    await shot(`${season}-door-1300`);
    if (season === 'winter') {
      await look(CAMS.door, 18.5);
      await shot(`${season}-door-evening`);
    }
  }
}
if (scenes.includes('cam')) {
  // Camera tries: QOTI_CAMS='[[x,z,dist,turn,tilt],...]'.
  await open('fixture=grown&season=summer&day=3');
  for (const [i, c] of JSON.parse(process.env.QOTI_CAMS ?? '[]').entries()) {
    await look(c, Number(process.env.QOTI_HOUR ?? 11));
    await shot(`cam-${i}`);
  }
}
if (scenes.includes('stats')) {
  await open('fixture=grown&season=summer&day=3');
  for (const [name, cam] of [
    ['street-mid', CAMS.mid],
    ['street-close', CAMS.close],
    ['street-lane', CAMS.lane],
  ]) {
    await look(cam, 11);
    await page.waitForTimeout(6000);
    const s = await page.evaluate(() => ({
      stats: window.__qoti.stats(),
      layers: window.__qoti.layerTriangles?.(),
    }));
    console.log(name, JSON.stringify(s.stats), JSON.stringify(s.layers?.dressing ?? s.layers));
  }
}
await browser.close();
