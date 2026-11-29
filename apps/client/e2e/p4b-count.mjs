// P4B: counts what interrupts a grown valley over two game days at speed 3 (a script, not a spec).
//   QOTI_CLIENT_PORT=5262 node apps/client/e2e/p4b-count.mjs <label>   (label: before | after)
// Starts at 17:00, hides the canvas so the sim runs fast, and every 100 ms notes the cards that come
// to the front of the screen (a player would have to click each one away), the toasts, the feed rows
// and, once the post pile exists, what files there. Writes docs/build/screenshots/p4b-<label>-count.md.
import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';

const label = process.argv[2] ?? 'before';
const base = `http://localhost:${process.env.QOTI_CLIENT_PORT ?? 5262}`;
const quality = process.env.QOTI_QUALITY ?? 'low';
const browser = await chromium.launch({
  executablePath: process.env.QOTI_CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
page.on('pageerror', (e) => console.log('pageerror:', e.message));
await page.route('**/api/**', (r) => r.abort());
await page.goto(`${base}/?debug&clean&quality=${quality}&noguide&fixture=grown`);
await page.waitForFunction(() => window.__qoti?.status() === 'live', null, { timeout: 240000 });
await page.waitForTimeout(1500);
const q = (fn, arg) => page.evaluate(fn, arg);
const submit = (c) => q((c) => window.__qoti.submit(c), c);
const clock = () => q(() => window.__qoti.clock());
await submit({ t: 'time.setSpeed', speed: 0 });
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
  ])
    try {
      window.__qoti.setUi(n, v);
    } catch {
      /* not a signal */
    }
});
await page.addStyleTag({ content: 'canvas{display:none!important}' });
// The observer: runs in the page, every 100 ms.
await q(() => {
  const log = (window.__p4b = { opened: [], toasts: [], feed: [], pile: [], feedCounts: [] });
  const seen = new Set();
  const visible = (el) => {
    for (let e = el; e; e = e.parentElement) if (e.hidden) return false;
    return true;
  };
  setInterval(() => {
    const tick = window.__qoti.clock().tick;
    document.querySelectorAll('[role=dialog][data-testid]').forEach((el) => {
      const id = el.getAttribute('data-testid');
      if (visible(el) && !el.__counted) {
        el.__counted = true;
        log.opened.push({ id, tick });
      }
    });
    document.querySelectorAll('.toast').forEach((el) => {
      const t = el.textContent.trim();
      const k = 't:' + t;
      if (!seen.has(k)) {
        seen.add(k);
        log.toasts.push({ text: t, tick });
      }
    });
    document.querySelectorAll('[data-testid^="alert-"]').forEach((el) => {
      const k = el.getAttribute('data-testid');
      if (!seen.has(k)) {
        seen.add(k);
        log.feed.push({ key: k, text: el.textContent.trim().slice(0, 90), tick });
      }
    });
    const ac = document.querySelector('[data-testid="alerts"] .alert-count');
    if (ac) log.feedCounts.push(Number(ac.textContent));
    document.querySelectorAll('[data-testid^="pile-item-"]').forEach((el) => {
      const k = `${el.getAttribute('data-testid')}@day${Math.floor((tick + 1200) / 4800)}`;
      if (!seen.has(k)) {
        seen.add(k);
        log.pile.push({ key: k, tick });
      }
      const n = Number(el.closest('.post-pile')?.getAttribute('data-count') ?? 0);
      log.pileMax = Math.max(log.pileMax ?? 0, n);
    });
  }, 100);
});
const TPD = 4800;
// The tick of 00:00 is a multiple of TPD minus 1200 (the day starts at 06:00).
const hhmm = (t) => {
  const m = Math.floor((((t + 1200) % TPD) * 60) / 200);
  return `day ${Math.floor((t + 1200) / TPD)} ${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
const c = await clock();
console.log('start', hhmm(c.tick));
const target = (() => {
  const t = c.tick;
  const dayStart = Math.floor((t + 1200) / TPD) * TPD - 1200;
  let at = dayStart + 17 * 200;
  if (at <= t) at += TPD;
  return at;
})();
await submit({ t: 'time.setSpeed', speed: 3 });
let closes = 0;
const run = async (until) => {
  for (let i = 0; i < 40000; i++) {
    await page.waitForTimeout(150);
    const open = await q(
      () =>
        [...document.querySelectorAll('[role=dialog][data-testid]')].filter((el) => {
          for (let e = el; e; e = e.parentElement) if (e.hidden) return false;
          return true;
        }).length,
    );
    if (open > 0) {
      await page.keyboard.press('Escape');
      closes += 1;
    }
    if ((await clock()).tick >= until) return;
  }
};
await run(target);
await q(() => {
  const l = window.__p4b;
  l.opened.length = 0;
  l.toasts.length = 0;
  l.feed.length = 0;
  l.pile.length = 0;
  l.feedCounts.length = 0;
});
closes = 0;
const from = (await clock()).tick;
await run(from + 2 * TPD);
await submit({ t: 'time.setSpeed', speed: 0 });
const to = (await clock()).tick;
const log = await q(() => window.__p4b);
const logNight = log;
const rowsAtDay = 'see p4b-feed.md';
const rowHeights = [];
const by = (rows, f) => {
  const m = new Map();
  for (const r of rows) m.set(f(r), (m.get(f(r)) ?? 0) + 1);
  return [...m].map(([k, n]) => `${k}: ${n}`).join(', ') || 'none';
};
const md = [
  `# P4B ${label} count`,
  '',
  `Grown fixture, quality=${quality}, 1366 x 768, from ${hhmm(from)} to ${hhmm(to)} at speed 3 (two game days). Cards are counted when they come to the front of the screen unasked (each one a player would have to click away); the run presses Esc on each.`,
  '',
  `- Cards that came to the front: ${log.opened.length} (${by(log.opened, (r) => r.id)})`,
  `- Esc presses to clear them: ${closes}`,
  `- Toasts: ${log.toasts.length}${log.toasts.length ? ' (' + log.toasts.map((t) => JSON.stringify(t.text.slice(0, 60))).join('; ') + ')' : ''}`,
  `- Distinct feed rows shown: ${log.feed.length}; feed count in the header ranged ${Math.min(...log.feedCounts, 0)} to ${Math.max(0, ...log.feedCounts)}; rows unfolded at 17:00: ${rowsAtDay}, heights in px: ${rowHeights.join(', ') || 'none'}`,
  `- Largest pile at once: ${log.pileMax ?? 0}`,
  `- Post pile entries seen: ${log.pile.length}${log.pile.length ? ' (' + log.pile.map((p) => p.key).join('; ') + ')' : ''}`,
  '',
  '## Feed rows, in order of first showing',
  ...log.feed.map((f) => `- ${hhmm(f.tick)}: ${f.key}: ${f.text}`),
  '',
  '## Cards, in order (the night after the count included)',
  ...logNight.opened.map((o) => `- ${hhmm(o.tick)}: ${o.id}`),
  '',
];
const out = `docs/build/screenshots/p4b-${label}-count.md`;
writeFileSync(out, md.join('\n'));
console.log(md.join('\n'));
await browser.close();
