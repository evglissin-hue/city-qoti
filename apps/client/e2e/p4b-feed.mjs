// P4B: the left feed and the post pile, measured and shot (a script, not a spec).
//   QOTI_CLIENT_PORT=5262 node apps/client/e2e/p4b-feed.mjs <label> [width]   (label: before | after)
// Opens the grown fixture, unfolds the feed, prints its rows (words, one-line check, tooltip) and takes
// the day and lamplight shots as JPEG into docs/build/screenshots/p4b-<label>-*.jpg. After the change it
// also files an edition and a season card into the pile and shoots that.
import { chromium } from '@playwright/test';
import { appendFileSync } from 'node:fs';

const label = process.argv[2] ?? 'before';
const width = Number(process.argv[3] ?? 1366);
const base = `http://localhost:${process.env.QOTI_CLIENT_PORT ?? 5262}`;
const out = 'docs/build/screenshots';
const browser = await chromium.launch({
  executablePath: process.env.QOTI_CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width, height: 768 } });
page.on('pageerror', (e) => console.log('pageerror:', e.message));
await page.route('**/api/**', (r) => r.abort());
await page.goto(`${base}/?debug&clean&quality=medium&noguide&fixture=grown`);
await page.waitForFunction(() => window.__qoti?.status() === 'live', null, { timeout: 240000 });
await page.waitForTimeout(2000);
const q = (fn, arg) => page.evaluate(fn, arg);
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
  ])
    try {
      window.__qoti.setUi(n, v);
    } catch {
      /* not a signal */
    }
});
const shot = async (name) => {
  await page.waitForTimeout(800);
  await page.screenshot({
    path: `${out}/p4b-${label}-${name}-${width}.jpg`,
    type: 'jpeg',
    quality: 82,
    timeout: 240000,
  });
  console.log('shot', name);
};
const fold = page.getByTestId('feed-fold');
if (await fold.count()) {
  if ((await fold.getAttribute('aria-expanded')) === 'false') await fold.click();
}
await page.waitForTimeout(500);
const rows = await q(() =>
  [...document.querySelectorAll('li.alert .alert-body')].map((e) => ({
    text: e.querySelector('.alert-line')?.textContent ?? '',
    h: Math.round(e.getBoundingClientRect().height),
    note: !!e.querySelector('.alert-note'),
    title: e.getAttribute('title'),
  })),
);
const total = await q(
  () => document.querySelector('[data-testid="alerts"] .alert-count')?.textContent ?? 'none',
);
const lines = [
  `## Feed at rest, ${width} px wide (${label})`,
  '',
  `Header count ${total}; rows showing: ${rows.length}.`,
  ...rows.map((r) => `- ${r.h}px${r.note ? ', with a note line' : ''}: ${r.text}`),
  '',
];
console.log(lines.join('\n'));
appendFileSync(`${out}/p4b-${label}-feed.md`, lines.join('\n'));
await q(() => window.__qoti.setHour(13));
await page.waitForTimeout(1500);
const pins = await q(() => {
  const all = [...document.querySelectorAll('.gap-anchor')];
  return {
    total: all.length,
    shown: all.filter((e) => e.style.visibility === 'visible').length,
    withText: [...document.querySelectorAll('.gap-pin')].filter((e) => (e.textContent ?? '').trim()).length,
  };
});
console.log('pins', JSON.stringify(pins));
appendFileSync(
  `${out}/p4b-${label}-feed.md`,
  `Gap pins on the map at the default camera: ${pins.shown} shown of ${pins.total}; pins carrying text: ${pins.withText}.\n`,
);
await shot('feed-day');
if (label === 'after') {
  const pin = page.locator('.gap-pin').first();
  if (await pin.count()) {
    await pin.hover({ force: true }).catch(() => {});
    await shot('pin-hover');
    await page.mouse.move(700, 400);
  }
}
await q(() => window.__qoti.setHour(21));
await shot('feed-lamplight');
if (label === 'after') {
  // Quiet post: an edition and a season card arrive as the session hooks would send them.
  await q(() => window.__qoti.post('card'));
  await q(() => window.__qoti.post('edition'));
  await shot('pile');
}
await browser.close();
