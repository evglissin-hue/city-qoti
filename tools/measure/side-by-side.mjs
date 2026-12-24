// Builds side by side (a script, not a spec): what opening the grown village and a frame of it cost each of them,
// in processor time and in turns. On a machine without a graphics chip, with other work on it, wall times
// say nothing and even processor time doubles while a neighbor shares the core; taking turns puts the noise
// on every build alike, and the least of the turns is the cost. Linux only (it reads /proc). Serve each build first:
//   npx vite build --outDir /tmp/before && npx vite preview --outDir /tmp/before --port 5271 --strictPort
//   QOTI_CHROMIUM=/opt/pw-browsers/chromium node tools/measure/side-by-side.mjs before:5271 after:5272
// Env: QOTI_QUALITY (medium), QOTI_TURNS (5), QOTI_HOUR (11), QOTI_VIEWS (a comma list of the names below).
import { readFileSync, readdirSync } from 'node:fs';
import { chromium } from '@playwright/test';

const builds = process.argv.slice(2).map((a) => a.split(':'));
if (builds.length < 1) throw new Error('name:port for each build');
const quality = process.env.QOTI_QUALITY ?? 'medium';
const turns = Number(process.env.QOTI_TURNS ?? 5);
const hour = Number(process.env.QOTI_HOUR ?? 11);
const town = { x: 130, z: 87, yaw: 0.7 };
const VIEWS = {
  village: { ...town, distance: 62, pitch: 0.85 },
  street: { ...town, distance: 16, pitch: 0.45 },
  far: { ...town, distance: 120, pitch: 0.9 },
  river: { x: 107, z: 80, distance: 30, pitch: 0.55, yaw: 0.9 },
  wood: { x: 80, z: 95, distance: 40, pitch: 0.55, yaw: 0.7 },
  meadow: { x: 165, z: 80, distance: 30, pitch: 0.5, yaw: 0.6 },
};
const views = (process.env.QOTI_VIEWS ?? Object.keys(VIEWS).join(',')).split(',');

/** Processor seconds of every process under this one, the ones that have ended included. */
function spent() {
  const kids = new Map();
  const own = new Map();
  for (const pid of readdirSync('/proc')) {
    if (!/^\d+$/.test(pid)) continue;
    try {
      const stat = readFileSync(`/proc/${pid}/stat`, 'utf8');
      const f = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
      kids.set(f[1], [...(kids.get(f[1]) ?? []), pid]);
      own.set(pid, (Number(f[11]) + Number(f[12]) + Number(f[13]) + Number(f[14])) / 100);
    } catch {
      // It ended while we looked.
    }
  }
  const sum = (pid) => (kids.get(pid) ?? []).reduce((n, k) => n + (own.get(k) ?? 0) + sum(k), 0);
  return sum(String(process.pid));
}

const pages = [];
for (const [name, port] of builds) {
  const browser = await chromium.launch({
    ...(process.env.QOTI_CHROMIUM ? { executablePath: process.env.QOTI_CHROMIUM } : {}),
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.setDefaultTimeout(600_000);
  page.on('pageerror', (e) => console.error(name, 'pageerror:', e.message));
  pages.push({
    name,
    browser,
    page,
    url: `http://localhost:${port}/?debug&quality=${quality}&fixture=grown&noguide&fixedres&refine=0`,
    opened: [],
    took: {},
  });
}

for (let k = 0; k <= Math.min(3, turns); k++)
  for (const b of pages) {
    const before = spent();
    await b.page.goto(b.url);
    await b.page.waitForFunction(() => window.__qoti?.status() === 'live');
    // (The first one fills the browser's cache.)
    if (k) b.opened.push(spent() - before);
    if (k < Math.min(3, turns)) await b.page.goto('about:blank');
  }
for (const b of pages) {
  await b.page.evaluate((h) => window.__qoti.setHour(h), hour);
  await b.page.getByTestId('speed-0').click();
}

/** Draws `n` moving frames, and the still one after each when asked; how many of each it saw. */
const draw = (page, n, still) =>
  page.evaluate(
    async ([n, still]) => {
      const q = window.__qoti;
      const r = q.renderer();
      const seen = {};
      const until = async (mode) => {
        const t0 = performance.now();
        let drawn = q.stats().drawn;
        while (performance.now() - t0 < 60_000) {
          await new Promise(requestAnimationFrame);
          const s = q.stats();
          if (s.drawn === drawn) continue;
          seen[s.mode] = (seen[s.mode] ?? 0) + s.drawn - drawn;
          drawn = s.drawn;
          if (s.mode === mode) return;
        }
      };
      for (let i = 0; i < n; i++) {
        r.rig.rotateBy(i % 2 ? -0.001 : 0.001, 0);
        r.rig.snap();
        r.invalidate();
        await until('moving');
        if (still) await until('still');
      }
      return { seen, triangles: q.stats().triangles };
    },
    [n, still],
  );

for (const v of views) {
  for (const b of pages) {
    b.took[v] = { moving: [], still: [] };
    await b.page.evaluate((view) => window.__qoti.view(view), VIEWS[v]);
    // Until everything the view needs is built.
    for (let k = 0, last = -1; k < 8; k++) {
      const { triangles } = await draw(b.page, 3, false);
      if (triangles === last) break;
      last = triangles;
    }
    await draw(b.page, 1, true);
  }
  for (let k = 0; k < turns; k++)
    for (const b of pages) {
      let before = spent();
      const m = await draw(b.page, 3, false);
      const moving = (spent() - before) / Math.max(1, m.seen.moving ?? 0);
      before = spent();
      const s = await draw(b.page, 1, true);
      b.took[v].moving.push(moving);
      b.took[v].still.push(spent() - before - moving * (s.seen.moving ?? 1));
    }
}

const first = pages[0];
const row = (what, of, unit) => {
  const least = pages.map((b) => Math.min(...of(b)) * unit);
  const cells = least.map((n) => (unit === 1 ? n.toFixed(1) : Math.round(n).toLocaleString('en-US')));
  const to = least.slice(1).map((n) => (n / least[0]).toFixed(2));
  console.log(`| ${[what, ...cells, ...to].join(' | ')} |`);
};
console.log(
  `| | ${[...pages.map((b) => b.name), ...pages.slice(1).map((b) => `${b.name} to ${first.name}`)].join(' | ')} |`,
);
console.log(`|${'---|'.repeat(pages.length * 2)}`);
row('Opening, s', (b) => b.opened, 1);
for (const v of views)
  for (const mode of ['moving', 'still']) row(`${v}, ${mode}, ms`, (b) => b.took[v][mode], 1000);
for (const b of pages) await b.browser.close();
