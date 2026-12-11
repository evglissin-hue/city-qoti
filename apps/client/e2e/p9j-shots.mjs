// P9J shots (a script, not a spec): the things people do on the grown valley, each close (about four
// figure heights across) and at game size, and the village at 10:00 and
// 14:00 for the five-at-once measure.
//   (in apps/client) QOTI_CLIENT_PORT=5300 QOTI_RELAY_PORT=8910 npx vite --port 5300 --strictPort
//   QOTI_CLIENT_PORT=5300 node apps/client/e2e/p9j-shots.mjs [shot ...]
// A doing is forced (`__qoti.forceLeisure`: only that doing, every place of it taken up; a work
// picks among its plans), its figures put at their places, and the camera looks at the busiest
// of them from in front. One page serves every shot of a season and weather.
// JPEG (quality 85) into docs/build/screenshots/p9j-<shot>.jpg (1600 x 900, cropped from a view
// drawn at twice the pixels) and p9j-<shot>-wide.jpg (1366 x 768).
import { chromium } from '@playwright/test';

const base = `http://localhost:${process.env.QOTI_CLIENT_PORT ?? 5300}`;
const only = [...process.argv.slice(2), ...(process.env.QOTI_SHOTS ?? '').split(',').filter(Boolean)];
const out = process.env.QOTI_OUT ?? 'docs/build/screenshots';
const wait = Number(process.env.QOTI_WAIT ?? 5000);
/** Close: photo mode's nearest. Wide: a player's usual view of a street. */
const CLOSE = Number(process.env.QOTI_CLOSE ?? 3);
const WIDE = Number(process.env.QOTI_WIDE ?? 14);

// name: [what, work (or null), season, weather, hour, yaw off the figure's front, tilt, url extra]
const SHOTS = {
  fish: ['fish', null, 'summer', 'clear', 7, 1.5, 0],
  garden: ['garden', 'water', 'summer', 'clear', 8, 1.3, 0],
  snip: ['garden', 'snip', 'summer', 'clear', 8, 1.3, 0],
  market: ['market', null, 'summer', 'clear', 15, 0.9, 0],
  // Low, under the tree's crown, from the side.
  nap: ['nap', null, 'summer', 'clear', 13.5, 1.6, -0.4],
  rest: ['rest', null, 'summer', 'clear', 17.5, 0.8, 0],
  hoe: ['field', 'hoe', 'summer', 'clear', 10, 1.3, 0],
  saw: ['trade', 'saw', 'summer', 'clear', 10, 1.3, 0],
  'lodge-chop': ['trade', 'chop', 'summer', 'clear', 10, 1.3, 0],
  // From the lodge's far side: the figure faces the pile and the lodge behind it.
  stack: ['trade', 'stack', 'summer', 'clear', 10, 3.0, 0],
  'fishery-rod': ['trade', 'fish', 'summer', 'clear', 10, 1.5, 0],
  nets: ['trade', 'nets', 'summer', 'clear', 10, 0.9, 0],
  // From the side and higher: a fruit bush stands before the stall.
  keeper: ['trade', 'keep', 'summer', 'clear', 10, 2.0, 0.3],
  pick: ['trade', 'pick', 'summer', 'clear', 10, 1.0, 0],
  hives: ['trade', 'hives', 'summer', 'clear', 10, 1.0, 0],
  sit: ['sit', null, 'summer', 'clear', 15, 0.2, 0],
  // Higher and further: the dug pond's new bank would otherwise rise past a low camera.
  ducks: ['ducks', null, 'summer', 'clear', 10, 1.4, 0.35],
  sow: ['field', 'sow', 'spring', 'clear', 10, 1.3, 0],
  // Low, under the crown of the home's own tree.
  chop: ['chop', null, 'autumn', 'clear', 9, 1.3, -0.5],
  scythe: ['field', 'scythe', 'autumn', 'clear', 10, 1.3, 0],
  bind: ['field', 'bind', 'autumn', 'clear', 10, 1.3, 0],
  well: ['well', null, 'autumn', 'cloudy', 7, 2.2, 0],
  shelter: ['shelter', null, 'autumn', 'rain', 11, 0.8, 0],
  warm: ['warm', null, 'winter', 'snow', 17, 0.8, 0],
  greet: ['greet', null, 'summer', 'clear', 16.5, 0.8, 0, '&simhour=16.87'],
  picnic: ['picnic', null, 'summer', 'clear', 13, 0.4, 0, '&gathering=picnic:on'],
  tea: ['tea', null, 'summer', 'clear', 15.5, 0.4, 0, '&gathering=tea:on'],
  morning: ['street', null, 'summer', 'clear', 10, 1.87, -0.15, '&simhour=10.37'],
  afternoon: ['street', null, 'summer', 'clear', 14, 1.87, -0.15, '&simhour=14.37'],
};

const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
/** Trees kept within this many tiles of the figure: its own tree for the nap and the shelter; none for a chop. */
const KEEP = { nap: 2, shelter: 2, chop: 0.2, trade: 0.2 };
/** Close shots taken from further out (seated groups). */
const DIST = { nets: 4.5, ducks: 4.5 };
/** Seated or low: the crop's middle nearer the feet. */
const LOW = ['nap', 'rest', 'sit', 'nets', 'picnic', 'tea'];

const HOMES = ['cottage', 'house', 'townhouse', 'herbalists-cottage', 'farmhouse', 'longhouse', 'terrace'];
const SEATS = [
  'bench',
  'curved-bench',
  'log-seat',
  'moon-bench',
  'ring-bench',
  'arbor-seat',
  'millstone-bench',
];

const browser = await chromium.launch({
  executablePath: process.env.QOTI_CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});

let page = null;
let pageKey = '';
let dug = false;

async function open(season, weather, extra) {
  const key = `${season}|${weather}|${extra}`;
  if (page && key === pageKey) return;
  await page?.close();
  pageKey = key;
  dug = false;
  // Drawn at twice the pixels: a close shot is the middle half around the figure at full size.
  page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => console.log('pageerror:', e.message));
  await page.route('**/api/**', (r) => r.abort());
  await page.goto(
    `${base}/?debug&fixture=grown&clean&noguide&fixedres&dpr=2&quality=medium&season=${season}&day=2&weather=${weather}${extra}`,
  );
  await page.waitForFunction(() => window.__qoti?.status() === 'live', null, { timeout: 480000 });
  for (const label of ['Done', 'Close', 'Later', 'Thank you', 'Back to it']) {
    const b = page.getByRole('button', { name: label, exact: true });
    if (await b.count())
      await b
        .first()
        .click()
        .catch(() => {});
  }
  await page.addStyleTag({ content: '.game-ui { display: none !important; }' });
  await page.evaluate(() => window.__qoti.renderer().photo.setPhoto(true));
}

/** Look only (this page's Mirror): the grown valley has no pond, so one is dug near a home. */
async function digPond() {
  if (dug) return;
  dug = true;
  const at = await page.evaluate((homes) => {
    const q = window.__qoti;
    const m = q.mirror();
    const free = (x, z) => !m.water(x, z) && !m.occupant(x, z) && !m.road(x, z);
    for (const h of [...m.buildings.values()].filter((b) => homes.includes(b.def)))
      for (let r = 3; r <= 9; r++)
        for (let dz = -r; dz <= r; dz++)
          for (let dx = -r; dx <= r; dx++) {
            const [x0, z0] = [h.x + dx, h.z + dz];
            let ok = true;
            for (let z = z0 - 1; z <= z0 + 4 && ok; z++)
              for (let x = x0 - 1; x <= x0 + 4 && ok; x++) ok = free(x, z);
            if (!ok) continue;
            q.paintLayer('tree', x0 - 1, z0 - 1, x0 + 4, z0 + 4, 0);
            q.paintLayer('water', x0, z0, x0 + 3, z0 + 3, 3);
            m.revision.value++;
            return [x0, z0];
          }
    return null;
  }, HOMES);
  console.log('pond at', JSON.stringify(at));
}

/** Where to look: the busiest place of the doing (or, for the street, of all of them). */
async function findSpot(what, work) {
  const deadline = Date.now() + 40000;
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(1500);
    const spot = await page.evaluate(
      ([what, work, deadline]) => {
        const q = window.__qoti;
        q.leisureArrive();
        const st = q.leisure();
        if (!st) return null;
        const m = q.mirror();
        const pos = (id) => {
          const a = m.agents.latest;
          for (let o = 0; o + 8 <= a.length; o += 8) if (a[o] === id) return [a[o + 1], a[o + 2], a[o + 4]];
          return null;
        };
        const forced = !['sit', 'greet', 'picnic', 'tea', 'street'].includes(what);
        let points = [];
        if (forced)
          points = st.plans
            .filter((p) => p.kind === what && p.at && (!work || p.work === work))
            .map((p) => ({ ...p }));
        else if (what === 'sit') points = st.sits.filter((p) => p.on !== 'ground');
        else if (what === 'greet')
          points = st.greets.flatMap(([a]) => {
            const p = pos(a);
            return p ? [{ id: a, x: p[0], z: p[1], heading: p[2] }] : [];
          });
        else if (what === 'picnic' || what === 'tea') {
          const g = m.gatherings.value.find((x) => x.kind === what);
          if (g) points = [{ id: 0, x: g.x + 0.5, z: g.z + 0.5, heading: 0, state: g.state }];
        } else {
          points = [
            ...st.plans
              .filter((p) => p.at)
              .map((p) => ({
                ...p,
                k: p.kind === 'trade' || p.kind === 'garden' ? `${p.kind}:${p.work}` : p.kind,
              })),
            ...st.fields.map((f) => ({ ...f, heading: 0, k: 'field' })),
            ...st.sits.map((p) => ({ ...p, k: 'sit' })),
            ...st.greets.flatMap(([a]) => {
              const p = pos(a);
              return p ? [{ id: a, x: p[0], z: p[1], heading: p[2], k: 'greet' }] : [];
            }),
            // The doings before P9J count too: the doorstep's sweeping, laundry, pipe and chats.
            ...q.doings().doors.map(([id, doing, x, z]) => ({ id, x, z, heading: 0, k: `door:${doing}` })),
          ];
        }
        if (!points.length) return null;
        const r = what === 'street' ? 11 : 3;
        let best = null;
        let most = -1;
        for (const p of points) {
          const near = points.filter((o) => Math.abs(o.x - p.x) + Math.abs(o.z - p.z) <= r);
          // The street: the most kinds, then the fewest tree crowns over them (an orchard hides its hands).
          let trees = 0;
          if (what === 'street')
            for (const o of near)
              for (let dz = -1; dz <= 1; dz++)
                for (let dx = -1; dx <= 1; dx++)
                  if (m.tree(Math.floor(o.x) + dx, Math.floor(o.z) + dz)) trees++;
          const n = what === 'street' ? new Set(near.map((o) => o.k)).size - trees * 0.1 : near.length;
          // Ties go to the last (the ducks: the dug pond's west bank, where the camera looks over the water).
          if (n >= most) [best, most] = [{ ...p, near: n, kinds: [...new Set(near.map((o) => o.k))] }, n];
        }
        // The street waits a while for five at once, then takes the best it has (the log says how many).
        if (what === 'street' && most < 5 && Date.now() < deadline) return null;
        if (what === 'street') {
          const near = points.filter((o) => Math.abs(o.x - best.x) + Math.abs(o.z - best.z) <= r);
          best.x = near.reduce((s, o) => s + o.x, 0) / near.length;
          best.z = near.reduce((s, o) => s + o.z, 0) / near.length;
          const all = {};
          for (const p of points) all[p.k] = (all[p.k] ?? 0) + 1;
          best.all = all;
        }
        return best;
      },
      [what, work, deadline],
    );
    if (spot) return spot;
  }
  return null;
}

/** The camera out in front of the spot, the yaw with the fewest buildings between; trees in the way cleared. */
async function look(spot, yaw, d, tilt, keepTrees, keep) {
  const camYaw = await page.evaluate(
    ([x, z, want, d, keepTrees, keep, front]) => {
      const q = window.__qoti;
      const m = q.mirror();
      const ray = (a) => {
        const tiles = [];
        for (let s = 0.8; s <= Math.min(d + 1.5, 4); s += 0.4)
          tiles.push([Math.floor(x + Math.sin(a) * s), Math.floor(z + Math.cos(a) * s)]);
        return tiles;
      };
      let best = want;
      let least = Infinity;
      // The side asked for, then the same angle on the figure's other side, then a turn either way.
      const mirror = 2 * front - want;
      const tries = keepTrees
        ? [want]
        : [want, mirror, ...[0.3, 0.6, 0.9].flatMap((o) => [want + o, want - o, mirror + o, mirror - o])];
      for (const a of tries) {
        const n = ray(a).filter(([tx, tz]) => m.occupant(tx, tz)).length;
        if (n < least) [best, least] = [a, n];
      }
      if (!keepTrees)
        for (const [rx, rz] of [[Math.floor(x), Math.floor(z)], ...ray(best)])
          for (let dz = -1; dz <= 1; dz++)
            for (let dx = -1; dx <= 1; dx++) {
              const [tx, tz] = [rx + dx, rz + dz];
              if (m.tree(tx, tz) && Math.abs(tx + 0.5 - x) + Math.abs(tz + 0.5 - z) > keep)
                q.paintLayer('tree', tx, tz, tx, tz, 0);
            }
      return best;
    },
    [spot.x, spot.z, spot.heading + yaw, d, keepTrees, keep, spot.heading],
  );
  const ahead = d * 0.12;
  await page.evaluate(
    ([x, z, d, yawTo, pitch]) => {
      const rig = window.__qoti.renderer().rig;
      rig.focus(x, z, d, pitch);
      rig.rotateBy(yawTo - rig.goal.yaw, 0);
      rig.snap();
    },
    [spot.x + Math.sin(camYaw) * ahead, spot.z + Math.cos(camYaw) * ahead, d, camYaw, 1.0 + tilt],
  );
}

for (const [name, [what, work, season, weather, hour, yaw, tilt, extra = '']] of Object.entries(SHOTS)) {
  if (only.length && !only.includes(name)) continue;
  await open(season, weather, extra);
  await page.evaluate(
    ([weather, hour, gathering, season]) => {
      const q = window.__qoti;
      const m = q.mirror();
      m.weather.value = { ...m.weather.value, today: weather };
      // The URL's season dresses the look only; the plans read the clock's (the field's work, the
      // orchard's months), so this page's Mirror is told the same season.
      m.clock.value = { ...m.clock.value, season };
      if (!gathering) m.festival.value = null;
      q.setHour(hour + 0.37);
    },
    [weather, hour, what === 'picnic' || what === 'tea', SEASONS.indexOf(season)],
  );
  if (what === 'ducks') await digPond();
  if (what === 'sit') {
    const ids = await page.evaluate((seats) => {
      const q = window.__qoti;
      const m = q.mirror();
      const all = [...m.decor.values()].filter((d) => seats.includes(d.def));
      let best = [];
      for (const d of all) {
        const near = all.filter((o) => Math.abs(o.fx - d.fx) + Math.abs(o.fz - d.fz) <= 6 * 256);
        if (near.length > best.length) best = near;
      }
      return q.sitters(best.slice(0, 3).map((d) => d.id));
    }, SEATS);
    console.log('sitters', JSON.stringify(ids));
  }
  const forced = !['sit', 'greet', 'picnic', 'tea', 'street'].includes(what);
  await page.evaluate(
    ([k, w]) => window.__qoti.forceLeisure(k, w),
    [forced ? what : null, what === 'trade' || what === 'garden' ? work : null],
  );
  const spot = await findSpot(what, work);
  if (!spot) {
    console.log(name, 'nothing to look at');
    continue;
  }
  const keep = KEEP[what] ?? 0.6;
  const street = what === 'street';
  const party = what === 'picnic' || what === 'tea';
  const shots = street
    ? [['', 12, false]]
    : [
        ['', party ? 4 : (DIST[name] ?? CLOSE), true],
        ['-wide', WIDE, false],
      ];
  for (const [suffix, d, crop] of shots) {
    await look(spot, yaw, d, suffix ? -0.15 : tilt, street, keep);
    await page.waitForTimeout(wait);
    if (crop) {
      // The focus can sit off the figure where the ground was dug in the page (the ducks' pond): pan
      // until the figure's feet are in the middle.
      const moved = await page.evaluate(
        ([x, z]) => {
          const q = window.__qoti;
          const s = q.screenOfFp(Math.round(x * 256), Math.round(z * 256));
          if (!s || (Math.abs(s.x - 683) < 150 && Math.abs(s.y - 384) < 150)) return false;
          const rig = q.renderer().rig;
          rig.panByPixels(683 - s.x, 384 - s.y);
          rig.snap();
          return true;
        },
        [spot.x, spot.z],
      );
      if (moved) await page.waitForTimeout(wait);
    }
    const file = `${out}/p9j-${name}${suffix}.jpg`;
    let clip;
    if (crop) {
      // The middle half around the figure (its feet's screen point, lifted by about half its height).
      const s = await page.evaluate(
        ([x, z]) => window.__qoti.screenOfFp(Math.round(x * 256), Math.round(z * 256)),
        [spot.x, spot.z],
      );
      // 800 by 450 of the 1366 by 768 view: about four figure heights across.
      // A point off the view (a dug pond's ground, say) falls back to the view's middle, the focus.
      const on = s && s.x >= 0 && s.x <= 1366 && s.y >= 0 && s.y <= 768;
      const cx = Math.max(400, Math.min(1366 - 400, on ? s.x : 683));
      const cy = Math.max(225, Math.min(768 - 225, (on ? s.y : 384) - (LOW.includes(what) ? 40 : 90)));
      clip = { x: cx - 400, y: cy - 225, width: 800, height: 450 };
    }
    await page.screenshot({
      path: file,
      type: 'jpeg',
      quality: 85,
      timeout: 240000,
      ...(clip ? { clip, scale: 'device' } : { scale: 'css' }),
    });
    console.log(file);
  }
  const words = await page.evaluate(
    (id) => window.__qoti.leisure()?.plans.find((p) => p.id === id)?.words,
    spot.id,
  );
  console.log(
    name,
    JSON.stringify({ x: spot.x, z: spot.z, near: spot.near, kinds: spot.kinds, all: spot.all, words }),
  );
  if (street) {
    // What the hand props add: one draw a held kind (two with someone near), from the street's view.
    const draws = await page.evaluate(() => {
      const q = window.__qoti;
      const held = [];
      q.renderer().scene.traverse((o) => {
        if (o.isInstancedMesh && o.geometry.name.startsWith('prop:') && o.count > 0)
          held.push(`${o.geometry.name}x${o.count}`);
      });
      return { held, agents: q.layerDraws()?.agents };
    });
    console.log(name, 'props', JSON.stringify(draws));
  }
}
await page?.close();
await browser.close();
