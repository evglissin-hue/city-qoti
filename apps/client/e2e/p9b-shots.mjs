// P9B shots (a script, not a spec): the goods marks, the line drawings before and the painted marks
// after.
//   QOTI_CLIENT_PORT=5292 QOTI_RELAY_PORT=8902 npm run dev
//   QOTI_CLIENT_PORT=5292 node apps/client/e2e/p9b-shots.mjs [sheet|topbar|zoom|all] [out dir]
// sheet   p9b-sheet-before-after.png: every good, old beside new, in the top bar's 24 px box (a
//         20 px mark), a 34 px box (28 px) and the big size, once as a 1x screen draws it (shown
//         twice the size, pixels kept) and once at 2x; under each, the rows with no names for the
//         blind test, on the paper, the light paper, by lamplight and dimmed. Prints each mark's
//         drawn box, so one that sits off the shared baseline or runs out of the frame is a number.
// topbar  p9b-topbar-ledger-{1250,1440,2000}.png, a 2x close-up of the stores, and the Balances book.
// zoom    a working sheet for redrawing (not saved with the others): the 20 px marks at 1x and 2x
//         blown up five times, then every mark large. P9B_EXTRA=a,b adds marks that are not goods.
// The old drawings and their colors are read out of git (BEFORE), so the sheet can be retaken later.
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, statSync } from 'node:fs';
import sharp from 'sharp';

const BEFORE = 'ef3f9e9f';
const base = `http://localhost:${process.env.QOTI_CLIENT_PORT ?? 5292}`;
const mode = process.argv[2] ?? 'all';
const out = process.argv[3] ?? 'docs/build/screenshots';
const GAME = `${base}/?debug&quality=low&noguide&clean&fixture=hamlet`;
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.QOTI_CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });

/** Every good the content defines, by id. */
const GOODS = [...git('show', 'HEAD:packages/content/src/goods.ts').matchAll(/^ {2}id: '([a-z-]+)'/gm)]
  .map((m) => m[1])
  .sort();
const nameOf = (id) => {
  const s = id.replace('family-', '').replace('-', ' ');
  return s[0].toUpperCase() + s.slice(1) + (id.startsWith('family-') ? ' (family)' : '');
};

/** The line drawings as they were: good id to SVG markup, and the colors the old CSS gave them. */
function before() {
  const marks = {};
  for (const m of git('show', `${BEFORE}:apps/client/src/ui/goodIcons.tsx`).matchAll(
    /^ {2}'?([a-z-]+)'?: \[(.+)\],$/gm,
  ))
    marks[m[1]] = m[2].replace(/ key="[^"]*"/g, '').replace(/>, </g, '><');
  const colors = {};
  for (const file of ['village.css', 'hamlet.css'])
    for (const m of git('show', `${BEFORE}:apps/client/src/ui/${file}`).matchAll(
      /\.good-([a-z-]+) \{\s*--good: (#[0-9a-f]+);/g,
    ))
      colors[m[1]] = m[2];
  return { marks, colors };
}

// The old rules for .good-icon, word for word, under a name of their own.
const OLD_CSS = `
.old-icon { display: inline-grid; place-items: center; flex: none; width: 1.55em; height: 1.55em;
  border-radius: 50%; color: color-mix(in srgb, var(--good, #bbb) 45%, var(--ink));
  background: radial-gradient(circle at 45% 40%, color-mix(in srgb, var(--good, #ccc) 34%, #fffaf0), transparent 72%);
  vertical-align: -0.42em; }
.old-icon svg { width: 82%; height: 82%; fill: none; stroke: currentColor; stroke-width: 1.6;
  stroke-linecap: round; stroke-linejoin: round; }
.old-icon.big { width: 2.6rem; height: 2.6rem;
  border: 1.5px solid color-mix(in srgb, var(--good, #ccc) 50%, var(--line)); }
`;

const SHEET_CSS = `
html { background: #f8f0de; }
body { margin: 0; padding: 12px 14px 14px; width: max-content; background: var(--paper); color: var(--ink);
  font: 13px/1.1 'Alegreya Sans', 'Segoe UI', sans-serif; }
h1 { font-size: 15px; margin: 0 0 8px; }
.cols { display: flex; align-items: flex-start; gap: 22px; }
table { border-collapse: collapse; }
th { font-weight: 400; color: var(--ink-soft); font-size: 11px; padding: 0 5px 4px; }
td { padding: 0 5px; height: 44px; text-align: center; vertical-align: middle; }
td.name { text-align: left; font-weight: 700; min-width: 84px; }
td.new, th.new { background: var(--paper-light); }
/* The top bar's own box: 24 px (1250 to 1799 wide), and a size up. The mark fills five sixths. */
.s24 .good-icon, .s24 .old-icon { width: 24px; height: 24px; }
.s34 .good-icon, .s34 .old-icon { width: 34px; height: 34px; }
.label { color: var(--ink-soft); font-size: 11px; margin: 9px 0 3px; }
.blind { display: flex; gap: 8px; padding: 6px 8px; border-radius: 9px; width: max-content; }
.blind.light { background: var(--paper-light); }
.blind.lamp { background: #ecdbbd; }
.blind.easy > * { opacity: var(--easy, 0.62); }
.blind .gap { width: 22px; }
`;

/** Opens a bare page on the dev server with the game's stylesheets and the marks' module loaded. */
async function sheetPage(deviceScaleFactor) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 }, deviceScaleFactor });
  page.on('pageerror', (e) => console.log('pageerror:', e.message));
  await page.route('**/p9b-sheet.html', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<!doctype html><html><head></head><body></body></html>' }),
  );
  await page.goto(`${base}/p9b-sheet.html`);
  await page.evaluate(
    async ({ css }) => {
      for (const file of ['theme.css', 'hamlet.css', 'village.css', 'topbar/topbar.css'])
        await import(/* @vite-ignore */ `/src/ui/${file}`);
      const icons = await import(/* @vite-ignore */ '/src/ui/goodIcons.tsx');
      const families = await import(/* @vite-ignore */ '/src/ui/topbar/families.ts');
      // Preact as the marks' module got it: the same build, by the version its import carries.
      const jsx = performance
        .getEntriesByType('resource')
        .map((e) => e.name)
        .find((n) => n.includes('/deps/preact_jsx-runtime.js'));
      const v = jsx?.split('?')[1];
      const preact = await import(/* @vite-ignore */ `/node_modules/.vite/deps/preact.js${v ? `?${v}` : ''}`);
      // The game pins the page to the window; a sheet is as tall as it needs to be.
      const style = document.createElement('style');
      style.textContent = `html, body { height: auto !important; overflow: visible !important; }${css}`;
      document.head.appendChild(style);
      const el = (tag, cls, text) => {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text !== undefined) e.textContent = text;
        return e;
      };
      const mark = (good, cls = '') => {
        const s = document.createElement('span');
        preact.render(preact.h(icons.GoodIcon, { good, class: cls }), s);
        return s.firstElementChild;
      };
      window.p9b = { el, mark, family: families.FAMILY_ICON };
    },
    { css: OLD_CSS + SHEET_CSS },
  );
  return page;
}

/** The marks to show: every good, then the family marks that are not goods. */
async function marksOf(page) {
  const fam = await page.evaluate(() => window.p9b.family);
  const extra = [...new Set(Object.values(fam))].filter((id) => !GOODS.includes(id));
  // The top bar's stores, left to right, and what stood for each before.
  const bar = [
    ['Food', fam.food, 'bread'],
    ['Fuel', fam.fuel, 'firewood'],
    ['Timber', 'timber', 'timber'],
    ['Stone', 'stone', 'stone'],
    ['Brick', 'brick', 'brick'],
    ['Wares', fam.wares, 'cloth'],
    ['Treats', fam.treats, 'honey'],
  ].map(([name, id, old]) => ({ name, id, old }));
  const rows = [
    ...GOODS.map((id) => ({ id, old: id, name: nameOf(id) })),
    ...extra.map((id) => ({ id, old: bar.find((b) => b.id === id)?.old ?? id, name: nameOf(id) })),
  ];
  return { rows, bar };
}

async function drawSheet(page, { title, old, rows, bar }) {
  await page.evaluate(
    ({ title, old, rows, bar }) => {
      const { el, mark } = window.p9b;
      const oldMark = (good, cls = '') => {
        const s = el('span', `old-icon ${cls}`);
        if (old.colors[good]) s.style.setProperty('--good', old.colors[good]);
        s.innerHTML = old.marks[good] ? `<svg viewBox="0 0 24 24">${old.marks[good]}</svg>` : '';
        return s;
      };
      document.body.appendChild(el('h1', '', title));
      const cols = el('div', 'cols');
      const per = Math.ceil(rows.length / 3);
      for (let at = 0; at < rows.length; at += per) {
        const table = el('table');
        const head = el('tr');
        head.appendChild(el('th'));
        for (const size of ['20 px', '28 px', 'big']) {
          head.appendChild(el('th', '', `${size}, old`));
          head.appendChild(el('th', 'new', 'new'));
        }
        table.appendChild(head);
        for (const g of rows.slice(at, at + per)) {
          const tr = el('tr');
          tr.appendChild(el('td', 'name', g.name));
          for (const size of ['s24', 's34', 'big']) {
            const a = el('td', size);
            a.appendChild(oldMark(g.old, size === 'big' ? 'big' : ''));
            const b = el('td', `new ${size}`);
            b.appendChild(mark(g.id, size === 'big' ? 'big' : ''));
            tr.append(a, b);
          }
          table.appendChild(tr);
        }
        cols.appendChild(table);
      }
      document.body.appendChild(cols);
      const row = (label, cls, make, list = rows) => {
        document.body.appendChild(el('div', 'label', label));
        const r = el('div', `blind s24 ${cls}`);
        for (const g of list) r.appendChild(make(g));
        document.body.appendChild(r);
        return r;
      };
      row('No names, 20 px. Before:', '', (g) => oldMark(g.old));
      row('After, on the paper:', '', (g) => mark(g.id));
      row('After, on the light paper:', 'light', (g) => mark(g.id));
      row('After, by lamplight:', 'lamp', (g) => mark(g.id));
      row('After, dimmed as a store sitting easy:', 'easy', (g) => mark(g.id));
      const r = row(
        `The top bar's stores (${bar.map((b) => b.name).join(', ')}), before and after:`,
        '',
        (b) => oldMark(b.old),
        bar,
      );
      r.appendChild(el('span', 'gap'));
      for (const b of bar) r.appendChild(mark(b.id));
    },
    { title, old, rows, bar },
  );
  await page.waitForTimeout(300);
}

async function sheet() {
  const old = before();
  const shots = [];
  for (const dsf of [1, 2]) {
    const page = await sheetPage(dsf);
    const { rows, bar } = await marksOf(page);
    // The dimmed row follows the top bar's own rule for a store sitting easy.
    await page.evaluate(() => {
      const probe = document.createElement('div');
      probe.innerHTML = '<button class="balance-chip easy"><span class="good-icon"></span></button>';
      document.body.appendChild(probe);
      const o = getComputedStyle(probe.querySelector('.good-icon')).opacity;
      probe.remove();
      document.documentElement.style.setProperty('--easy', o);
    });
    const title =
      dsf === 1
        ? 'As a 1x screen draws them (shown twice the size, pixels kept)'
        : 'As a 2x screen draws them';
    await drawSheet(page, { title, old, rows, bar });
    if (dsf === 1) await frames(rows.map((r) => r.id));
    const body = page.locator('body');
    const box = await body.boundingBox();
    shots.push({ png: (await body.screenshot()).toString('base64'), w: box.width, h: box.height });
    await page.close();
  }
  // One picture: the 1x shot twice the size with its pixels kept, over the 2x shot as it is.
  const page = await browser.newPage({ viewport: { width: 800, height: 600 }, deviceScaleFactor: 1 });
  const imgs = shots.map(
    (s) =>
      `<img src="data:image/png;base64,${s.png}" style="display:block;width:${s.w * 2}px;height:${s.h * 2}px;image-rendering:pixelated">`,
  );
  await page.setContent(
    `<body style="margin:0;width:max-content;background:#f8f0de">${imgs.join('')}</body>`,
  );
  await page.waitForTimeout(200);
  const png = await page.locator('body').screenshot();
  await page.close();
  // Flat paper and a few inks: 256 colors hold it, at a fraction of the size.
  const file = `${out}/p9b-sheet-before-after.png`;
  await sharp(png)
    .png({ palette: true, colors: 256, dither: 0, compressionLevel: 9, effort: 10 })
    .toFile(file);
  console.log(`saved ${file} (${Math.round(statSync(file).size / 1024)} KB)`);
}

/**
 * The drawn box of each mark in its 24 unit frame, read off the pixels of a large drawing (outline
 * and all): the numbers behind "sits level" and "nothing is clipped". Sitting marks end near 21.3.
 */
async function frames(ids) {
  const K = 10; // pixels to a unit
  const page = await sheetPage(1);
  await page.evaluate(
    ({ ids, K }) => {
      const grid = window.p9b.el('div');
      grid.id = 'grid';
      grid.style.cssText = `display:grid;grid-template-columns:repeat(${ids.length},${24 * K}px);background:#fff;width:max-content`;
      for (const id of ids) {
        const m = window.p9b.mark(id);
        m.style.cssText = `width:${24 * K}px;height:${24 * K}px`;
        grid.appendChild(m);
      }
      document.body.style.padding = '0';
      document.body.appendChild(grid);
    },
    { ids, K },
  );
  const { data, info } = await sharp(await page.locator('#grid').screenshot())
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  await page.close();
  console.log('mark            left    top  right bottom   wide   tall   (units of 24, outline included)');
  const n = (v) => v.toFixed(1).padStart(6);
  ids.forEach((id, i) => {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -1;
    let y1 = -1;
    for (let y = 0; y < 24 * K; y++)
      for (let x = 0; x < 24 * K; x++)
        if (data[y * info.width + i * 24 * K + x] < 236) {
          x0 = Math.min(x0, x);
          y0 = Math.min(y0, y);
          x1 = Math.max(x1, x + 1);
          y1 = Math.max(y1, y + 1);
        }
    const f = [x0, y0, x1, y1].map((v) => v / K);
    const flag = f[0] < 1.5 || f[1] < 1.5 || f[2] > 22.5 || f[3] > 22.5 ? '  << close to the edge' : '';
    console.log(id.padEnd(14), ...f.map(n), n(f[2] - f[0]), n(f[3] - f[1]), flag);
  });
}

/** A working sheet: every new mark's 20 px self at 1x and 2x blown up, then every mark large. */
async function zoom() {
  const tiles = [];
  let ids = [];
  for (const dsf of [1, 2]) {
    const page = await sheetPage(dsf);
    const extra = (process.env.P9B_EXTRA ?? '').split(',').filter(Boolean);
    ids = [...(await marksOf(page)).rows.map((r) => r.id), ...extra];
    // P9B_BOX is the mark's box in pixels: 24 in the top bar, 17.5 in a good chip, 21 in a list.
    const px = Number(process.env.P9B_BOX ?? 24);
    await page.evaluate(
      ({ ids, px }) => {
        const grid = window.p9b.el('div');
        grid.id = 'grid';
        grid.style.cssText = `display:grid;grid-template-columns:repeat(9,${px}px);gap:6px 8px;padding:6px;background:var(--paper);width:max-content`;
        for (const id of ids) {
          const m = window.p9b.mark(id);
          m.style.cssText = `width:${px}px;height:${px}px`;
          grid.appendChild(m);
        }
        document.body.appendChild(grid);
      },
      { ids, px },
    );
    const grid = page.locator('#grid');
    const box = await grid.boundingBox();
    tiles.push({ png: (await grid.screenshot()).toString('base64'), w: box.width, h: box.height });
    await page.close();
  }
  const page = await sheetPage(1);
  await page.evaluate(
    ({ ids, tiles }) => {
      const { el, mark } = window.p9b;
      document.body.style.padding = '10px';
      for (const t of tiles) {
        const img = el('img');
        img.src = `data:image/png;base64,${t.png}`;
        img.style.cssText = `display:block;width:${t.w * 5}px;height:${t.h * 5}px;image-rendering:pixelated;margin-bottom:10px`;
        document.body.appendChild(img);
      }
      const grid = el('div');
      grid.style.cssText =
        'display:grid;grid-template-columns:repeat(9,auto);gap:6px 14px;justify-content:start';
      for (const id of ids) {
        const cell = el('div');
        cell.style.cssText = 'font-size:11px;text-align:center';
        const m = mark(id);
        m.style.cssText = 'width:120px;height:120px;display:block;outline:1px dotted rgba(0,0,0,.15)';
        cell.append(m, id);
        grid.appendChild(cell);
      }
      document.body.appendChild(grid);
    },
    { ids, tiles },
  );
  await page.waitForTimeout(200);
  await page.locator('body').screenshot({ path: `${out}/p9b-zoom.png` });
  await page.close();
  console.log(`saved ${out}/p9b-zoom.png`);
}

/** The game on the hamlet fixture, in the Ledger, settled. */
async function ledger(width, height, deviceScaleFactor) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor });
  page.on('pageerror', (e) => console.log('pageerror:', e.message));
  await page.route('**/api/**', (r) => r.abort());
  await page.goto(GAME);
  await page.waitForFunction(() => window.__qoti?.status() === 'live', null, { timeout: 480000 });
  await page.getByTestId('lens-ledger').click();
  await page.getByTestId('ledger-strip').waitFor();
  await page.mouse.move(5, height - 5);
  await page.waitForTimeout(600);
  return page;
}

/** The Ledger's top bar at three widths, a 2x close-up of the stores, and the Balances book. */
async function topbar() {
  for (const [width, height] of [
    [1250, 680],
    [1440, 900],
    [2000, 1100],
  ]) {
    const page = await ledger(width, height, 1);
    const box = await page.locator('.topbar').boundingBox();
    await page.screenshot({
      path: `${out}/p9b-topbar-ledger-${width}.png`,
      animations: 'disabled',
      clip: { x: 0, y: Math.max(0, box.y - 6), width, height: Math.min(height, box.height + 16) },
    });
    // Each store's chip and the box its mark is drawn in: the chips are the size they were.
    const chips = await page.evaluate(() =>
      [...document.querySelectorAll('.balance-chip')].map((c) => {
        const r = c.getBoundingClientRect();
        const i = c.querySelector('.good-icon').getBoundingClientRect();
        const inside = i.left >= r.left && i.right <= r.right && i.top >= r.top && i.bottom <= r.bottom;
        return `${c.dataset.testid.replace(/^\w+-/, '')} ${r.width.toFixed(1)}x${r.height.toFixed(1)} mark ${i.width.toFixed(0)}${inside ? '' : ' CLIPPED'}`;
      }),
    );
    console.log(`${width}px chips:`, chips.join(', '));
    await page.close();
  }
  const page = await ledger(1440, 900, 2);
  const strip = await page.getByTestId('ledger-strip').boundingBox();
  await page.screenshot({
    path: `${out}/p9b-topbar-stores-2x.png`,
    animations: 'disabled',
    clip: { x: strip.x - 6, y: Math.max(0, strip.y - 8), width: strip.width + 12, height: strip.height + 16 },
  });
  await page.getByTestId('balance-food').click();
  await page.waitForTimeout(900);
  await page.mouse.move(5, 895);
  const book = await page.locator('.book-slot').first().boundingBox();
  await page.screenshot({
    path: `${out}/p9b-balances.png`,
    animations: 'disabled',
    clip: {
      x: book.x - 8,
      y: book.y - 8,
      width: book.width + 16,
      height: Math.min(892 - book.y, book.height + 16),
    },
  });
  await page.close();
  console.log(`saved the top bar and Balances shots in ${out}`);
}

if (mode === 'sheet' || mode === 'all') await sheet();
if (mode === 'zoom') await zoom();
if (mode === 'topbar' || mode === 'all') await topbar();
await browser.close();
