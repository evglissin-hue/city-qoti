// P9J shots (a script, not a spec): the things people do, phase one (stand-in poses), on the grown
// valley.
//   QOTI_CLIENT_PORT=5300 QOTI_RELAY_PORT=8910 npm run dev
//   QOTI_CLIENT_PORT=5300 node apps/client/e2e/p9j-shots.mjs [shot ...]
// Each doing is forced (`__qoti.forceLeisure`: only that doing, every place of it taken up), its
// figures put at their places, and the camera looks at the busiest of them from in front.
// 1366 x 768 JPEG (quality 85) into docs/build/screenshots/p9j-one-<shot>.jpg.
import { chromium } from '@playwright/test';

const base = `http://localhost:${process.env.QOTI_CLIENT_PORT ?? 5300}`;
const only = process.argv.slice(2);
const out = process.env.QOTI_OUT ?? 'docs/build/screenshots';
const wait = Number(process.env.QOTI_WAIT ?? 6000);
const yawAdd = Number(process.env.QOTI_YAW ?? 0);
const tiltAdd = Number(process.env.QOTI_TILT ?? 0);
const distMul = Number(process.env.QOTI_DIST ?? 1);

// name: [what, season, weather, hour, distance, yaw off the figure's front, tilt (added to a pitch of 1)]
const SHOTS = {
  fish: ['fish', 'summer', 'clear', 7, 8, 1.5, 0],
  ducks: ['ducks', 'summer', 'clear', 10, 8, 1.4, 0],
  garden: ['garden', 'spring', 'clear', 8, 8, 1.3, 0],
  well: ['well', 'autumn', 'cloudy', 7, 8, 2.2, 0],
  chop: ['chop', 'autumn', 'clear', 9, 8, 1.3, 0],
  saw: ['saw', 'summer', 'clear', 10, 8, 1.3, 0],
  market: ['market', 'summer', 'clear', 15, 9, 2.3, 0],
  nap: ['nap', 'summer', 'clear', 13.5, 8, 0.8, 0],
  shelter: ['shelter', 'autumn', 'rain', 11, 9, 0.8, 0],
  warm: ['warm', 'winter', 'snow', 17, 8, 0.8, 0],
  rest: ['rest', 'summer', 'clear', 17.5, 8, 0.8, 0],
  field: ['field', 'spring', 'clear', 10, 9, 1.3, 0],
  sit: ['sit', 'summer', 'clear', 15, 7, 0.2, 0],
  greet: ['greet', 'summer', 'clear', 16.5, 8, 0.8, 0],
  picnic: ['picnic', 'summer', 'clear', 13, 10, 0.4, 0],
  street: ['street', 'summer', 'clear', Number(process.env.QOTI_STREET_HOUR ?? 17.2), 12, 1.87, -0.15],
};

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
for (const [name, [what, season, weather, hour, d0, yaw, tilt]] of Object.entries(SHOTS)) {
  if (only.length && !only.includes(name)) continue;
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.log('pageerror:', e.message));
  await page.route('**/api/**', (r) => r.abort());
  // The sim's own frames (walkers, sitters) follow its clock, not the debug hour: greetings and the
  // street open the valley with its sim run on to the hour (`?simhour`, app/fixture.ts).
  const gathering =
    (what === 'picnic' ? '&gathering=picnic:on' : '') +
    (what === 'greet' || what === 'street' ? `&simhour=${hour + 0.37}` : '');
  await page.goto(
    `${base}/?debug&fixture=grown&clean&noguide&fixedres&quality=medium&season=${season}&day=2&weather=${weather}${gathering}`,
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
  await page.evaluate(
    ([weather, hour, picnic]) => {
      const q = window.__qoti;
      const m = q.mirror();
      m.weather.value = { ...m.weather.value, today: weather };
      if (!picnic) m.festival.value = null;
      // A little past the hour: the debug hour holds the tick still, and a doing's window starts a
      // little after its slot does, so a tick held on a slot's first tick is in nobody's window.
      q.setHour(hour + 0.37);
    },
    [weather, hour, what === 'picnic'],
  );
  if (what === 'ducks') {
    // Look only (this page's Mirror): the grown valley has no pond, so one is dug near a home.
    const dug = await page.evaluate((homes) => {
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
    console.log('pond at', JSON.stringify(dug));
  }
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
  const forced = !['sit', 'greet', 'picnic', 'street'].includes(what);
  if (forced) await page.evaluate((k) => window.__qoti.forceLeisure(k), what);
  // Plans come with the next frames; the figures are then put at their places.
  let spot = null;
  const deadline = Date.now() + 40000;
  for (let i = 0; i < 40 && !spot; i++) {
    await page.waitForTimeout(1500);
    spot = await page.evaluate(
      ([what, forced, deadline]) => {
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
        let points = [];
        if (forced) points = st.plans.filter((p) => p.kind === what && p.at).map((p) => ({ ...p }));
        else if (what === 'field') points = st.fields.map((f) => ({ ...f, heading: 0 }));
        else if (what === 'sit') points = st.sits.filter((p) => p.on !== 'ground');
        else if (what === 'greet')
          points = st.greets.flatMap(([a]) => {
            const p = pos(a);
            return p ? [{ id: a, x: p[0], z: p[1], heading: p[2] }] : [];
          });
        else if (what === 'picnic') {
          const g = m.gatherings.value.find((x) => x.kind === 'picnic');
          if (g) points = [{ id: 0, x: g.x + 0.5, z: g.z + 0.5, heading: 0, state: g.state }];
        } else {
          points = [
            ...st.plans.filter((p) => p.at).map((p) => ({ ...p, k: p.kind })),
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
          const n = what === 'street' ? new Set(near.map((o) => o.k)).size : near.length;
          if (n > most) [best, most] = [{ ...p, near: n, kinds: [...new Set(near.map((o) => o.k))] }, n];
        }
        // The street waits a while for five at once, then takes the best it has (the log says how many).
        if (what === 'street' && most < 5 && Date.now() < deadline) return null;
        if (what === 'street') {
          // Look at the middle of the doings near it.
          const near = points.filter((o) => Math.abs(o.x - best.x) + Math.abs(o.z - best.z) <= r);
          best.x = near.reduce((s, o) => s + o.x, 0) / near.length;
          best.z = near.reduce((s, o) => s + o.z, 0) / near.length;
          const all = {};
          for (const p of points) all[p.k] = (all[p.k] ?? 0) + 1;
          best.all = all;
        }
        return best;
      },
      [what, forced, deadline],
    );
  }
  if (!spot) {
    console.log(name, 'nothing to look at');
    await page.close();
    continue;
  }
  await page.addStyleTag({ content: '.game-ui { display: none !important; }' });
  await page.evaluate(() => window.__qoti.renderer().photo.setPhoto(true));
  // The camera stands out in front of the figure (heading faces (sin, cos); the view starts at a
  // yaw of 0.5 and the camera sits at the focus plus (sin yaw, cos yaw)).
  // Close in, the rig keeps its focus under the middle of the view, so the focus is set a little in
  // front of the figure, toward the camera (and `look` takes tiles: it adds half a tile itself).
  // The rig rises over roofs and crowns, so of the yaws near the one asked for, the camera takes the
  // one with the fewest buildings between it and the figure; trees in the way (not the figure's own)
  // are cleared from this page's Mirror (look only).
  const camYaw = await page.evaluate(
    ([x, z, want, d, keepTrees, keep]) => {
      const q = window.__qoti;
      const m = q.mirror();
      const ray = (a) => {
        const tiles = [];
        // Only what stands near the figure can hide it from a camera this high.
        for (let s = 0.8; s <= Math.min(d + 1.5, 4); s += 0.4)
          tiles.push([Math.floor(x + Math.sin(a) * s), Math.floor(z + Math.cos(a) * s)]);
        return tiles;
      };
      let best = want;
      let least = Infinity;
      for (const o of keepTrees ? [0] : [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.2, -1.2]) {
        const n = ray(want + o).filter(([tx, tz]) => m.occupant(tx, tz)).length;
        if (n < least) [best, least] = [want + o, n];
      }
      if (!keepTrees)
        for (const [rx, rz] of ray(best))
          for (let dz = -1; dz <= 1; dz++)
            for (let dx = -1; dx <= 1; dx++) {
              const [tx, tz] = [rx + dx, rz + dz];
              if (m.tree(tx, tz) && Math.abs(tx + 0.5 - x) + Math.abs(tz + 0.5 - z) > keep)
                q.paintLayer('tree', tx, tz, tx, tz, 0);
            }
      return best;
    },
    [
      spot.x,
      spot.z,
      spot.heading + yaw + yawAdd,
      d0 * distMul,
      what === 'street',
      ['nap', 'shelter'].includes(what) ? 2 : 0.6,
    ],
  );
  const ahead = d0 * distMul * Number(process.env.QOTI_AHEAD ?? 0.12);
  // The rig itself: the focus, the distance, a pitch (the zoom curve lowers it close in) and the yaw.
  await page.evaluate(
    ([x, z, d, yawTo, pitch]) => {
      const rig = window.__qoti.renderer().rig;
      rig.focus(x, z, d, pitch);
      rig.rotateBy(yawTo - rig.goal.yaw, 0);
      rig.snap();
    },
    [
      spot.x + Math.sin(camYaw) * ahead,
      spot.z + Math.cos(camYaw) * ahead,
      d0 * distMul,
      camYaw,
      1.0 + tilt + tiltAdd,
    ],
  );
  await page.waitForTimeout(wait);
  const file = `${out}/p9j-one-${name}.jpg`;
  await page.screenshot({ path: file, type: 'jpeg', quality: 85, timeout: 240000 });
  const extra = await page.evaluate(
    ([id, x, z]) => ({
      screen: window.__qoti.screenOfFp(Math.round(x * 256), Math.round(z * 256)),
      words: id ? window.__qoti.leisure()?.plans.find((p) => p.id === id)?.words : null,
    }),
    [spot.id, spot.x, spot.z],
  );
  console.log(file, JSON.stringify(spot), JSON.stringify(extra));
  await page.close();
}
await browser.close();
