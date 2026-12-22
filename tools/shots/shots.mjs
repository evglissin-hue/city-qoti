#!/usr/bin/env node
// The shots tool: named scenes of the running game, as pictures, for a pull request, a look review
// or a before and after. It drives the dev client (`npm run dev` in another terminal) with Playwright
// and writes to shots/ at the repository root (ignored by git; docs/build/screenshots/README.md).
//
//   npm run shots                     every scene but stills
//   npm run shots -- grown books      some scenes
//   npm run shots -- --list           the scenes and what each shows
//   npm run shots -- grown --tag before --quality high --size 1440x900
//
// `stills` is the one scene that writes into the tree: the title's two pictures of the real
// renderer (apps/client/src/app/title/stills/, about a hundred KB each), redrawn when the look of
// the grown village changes.
//
// Do not edit client, art or sim source while a run is going: the dev server reloads the page on
// every change, and the run fails halfway ("Execution context was destroyed") or, worse, mixes
// pictures of the old look and the new. Take the before set, then edit, then take the after set.
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const { chromium } = createRequire(join(root, 'package.json'))('playwright');

/** The books opened by `books`, door by door as the Books shelf has them (ui/shelf.ts), then the rest. */
const BOOKS = [
  'wishes',
  'festival',
  'letters',
  'balances',
  'purse',
  'businesses',
  'watch',
  'notebook',
  'patterns',
  'town-book',
  'districts',
  'chronicle',
  'achievements',
  'field-guide',
  'storybook',
  'projects',
  'charter',
  'people',
  'plans',
];

/** Camera stands on the grown village: distance, turn, tilt, hour. */
const LOOKS = [
  ['valley-noon', 140, 0.4, -0.75, 11],
  ['town-noon', 60, 0.4, -0.7, 11],
  ['street-noon', 26, 0.9, -0.55, 11],
  ['close-afternoon', 14, 2.2, -0.42, 16],
  ['street-golden', 26, 0.9, -0.55, 18.5],
  ['street-dusk', 26, 0.9, -0.55, 19.5],
  ['street-night', 26, 0.9, -0.55, 22],
  ['town-night', 60, 0.4, -0.7, 22],
];

/** Stands on the grown village drawn as the Age of Steam: the default camera and the street. */
const STEAM_LOOKS = [
  ['town-day', 60, 0.4, -0.7, 11],
  ['street-day', 26, 0.9, -0.55, 11],
  ['close-day', 14, 2.2, -0.42, 15],
  ['town-golden', 60, 0.4, -0.7, 18.5],
  ['street-golden', 26, 0.9, -0.55, 18.5],
  ['town-night', 60, 0.4, -0.7, 22],
  ['street-night', 26, 0.9, -0.55, 22],
];

const SCENES = {
  title: 'the title, day and dusk, with the live backdrop',
  first: 'a new solo valley at its first frame, the welcome letter open',
  grown: 'the grown village from valley, town and street distance, noon to night',
  steam: 'the grown village drawn as the Age of Steam (the debug era switch): day, golden hour, night',
  books: 'every book of the grown village, opened in turn',
  cards: 'the evening edition and the season card of the grown village',
  town: "the Town's pages on the debug fixture: the board, the trial, the era's title card, districts, a contract, smoke",
  stills: "redraws the title's two stills into apps/client/src/app/title/stills/ (writes into the tree)",
};

function parse(argv) {
  const o = { scenes: [], base: 'http://localhost:5173', quality: 'medium', size: [1440, 900], tag: '' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--list') o.list = true;
    else if (a === '--base') o.base = argv[++i];
    else if (a === '--quality') o.quality = argv[++i];
    else if (a === '--tag') o.tag = argv[++i];
    else if (a === '--size') o.size = argv[++i].split('x').map(Number);
    else if (a.startsWith('--')) throw new Error(`Unknown option ${a}`);
    else o.scenes.push(a);
  }
  if (o.scenes.length === 0) o.scenes = Object.keys(SCENES).filter((s) => s !== 'stills');
  for (const s of o.scenes) if (!(s in SCENES)) throw new Error(`Unknown scene ${s} (--list names them)`);
  return o;
}

const opts = parse(process.argv.slice(2));
if (opts.list) {
  for (const [k, v] of Object.entries(SCENES)) console.log(`${k.padEnd(7)} ${v}`);
  process.exit(0);
}
try {
  await fetch(opts.base);
} catch {
  console.error(`Nothing answers at ${opts.base}. Start the game first: npm run dev`);
  process.exit(1);
}

const out = join(root, 'shots');
mkdirSync(out, { recursive: true });
const name = (n) => join(out, `${n}${opts.tag ? `-${opts.tag}` : ''}.png`);
const browser = await chromium.launch({
  // A machine without a GPU draws in software: slow, but the pictures are the same.
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
  ...(process.env.QOTI_CHROMIUM ? { executablePath: process.env.QOTI_CHROMIUM } : {}),
});
const [width, height] = opts.size;

async function page(size = [width, height]) {
  const p = await browser.newPage({ viewport: { width: size[0], height: size[1] } });
  p.on('pageerror', (e) => console.log(`  page error: ${e.message}`));
  return p;
}

async function save(p, n) {
  await p.screenshot({ path: name(n) });
  console.log(`  ${name(n)}`);
}

async function live(p) {
  await p.waitForFunction(() => window.__qoti?.status() === 'live', null, { timeout: 240_000 });
}

/** The grown village, paused, with no guide (`more` adds to the address, such as an era). */
async function grown(more = '') {
  const p = await page();
  await p.goto(`${opts.base}/?debug&quality=${opts.quality}&fixture=grown&noguide${more}`);
  await live(p);
  await p
    .getByTestId('speed-0')
    .click()
    .catch(() => {});
  const start = await p.evaluate(() => {
    const [x0, z0, x1, z1] = window.__qoti.mirror().meta.startArea;
    return [(x0 + x1) / 2, (z0 + z1) / 2];
  });
  return { p, start };
}

const run = {
  async title() {
    for (const light of ['day', 'dusk']) {
      const p = await page();
      await p.goto(`${opts.base}/?backdrop=live&titleLight=${light}&quality=${opts.quality}`);
      await p.locator('.title-backdrop[data-backdrop="live"]').waitFor({ timeout: 120_000 });
      await p.waitForTimeout(6000);
      await save(p, `title-${light}`);
      await p.close();
    }
  },

  async first() {
    const p = await page();
    await p.goto(`${opts.base}/?debug&quality=${opts.quality}`);
    await p.getByTestId('new-solo').click();
    await p.getByTestId('found-valley').click();
    await p.getByTestId('guide-letter').waitFor({ timeout: 120_000 });
    await p.waitForTimeout(6000);
    await save(p, 'first-frame');
    await p.close();
  },

  async grown() {
    const { p, start } = await grown();
    for (const [n, d, turn, tilt, hour] of LOOKS) {
      await p.evaluate((h) => window.__qoti.setHour(h), hour);
      await p.evaluate(([x, z, dd, t, tl]) => window.__qoti.look(x, z, dd, t, tl), [...start, d, turn, tilt]);
      await p.waitForTimeout(9000);
      await save(p, `grown-${n}`);
    }
    await p.close();
  },

  async steam() {
    // Every building as the Age of Steam builds it, grown homes in the Steam styles.
    const { p, start } = await grown('&era=steam&style=steam');
    for (const [n, d, turn, tilt, hour] of STEAM_LOOKS) {
      await p.evaluate((h) => window.__qoti.setHour(h), hour);
      await p.evaluate(([x, z, dd, t, tl]) => window.__qoti.look(x, z, dd, t, tl), [...start, d, turn, tilt]);
      await p.waitForTimeout(9000);
      await save(p, `steam-${n}`);
    }
    await p.close();
  },

  async books() {
    const { p } = await grown();
    for (const id of BOOKS) {
      await p.evaluate((i) => window.__qoti.openPanel(i), id);
      await p.waitForTimeout(1500);
      await save(p, `book-${id}`);
    }
    await p.close();
  },

  async cards() {
    const { p } = await grown();
    if (await p.evaluate(() => window.__qoti.edition())) {
      await p.waitForTimeout(1500);
      await save(p, 'card-edition');
      await p.getByTestId('edition-close').click();
    }
    if (await p.evaluate(() => window.__qoti.showSeasonCard())) {
      await p.waitForTimeout(1500);
      await save(p, 'card-season');
    }
    await p.close();
  },

  async town() {
    // The Town's story on the debug fixture (apps/client/src/app/townFixture.ts), each page in both
    // lenses, by day and by lamplight, at the width the game is most often played at.
    const at = async (spec) => {
      const p = await page([1250, 800]);
      await p.goto(
        `${opts.base}/?debug&clean&quality=${opts.quality}&noguide&fixture=grown&town=${spec},stopped`,
      );
      await live(p);
      await p.waitForTimeout(3000);
      return p;
    };
    const fourWays = async (p, n) => {
      for (const lens of ['ledger', 'hearth']) {
        await p.evaluate((l) => window.__qoti.setLens(l), lens);
        for (const [light, hour] of [
          ['day', 12],
          ['lamplight', 21],
        ]) {
          await p.evaluate((h) => window.__qoti.setHour(h), hour);
          await p.waitForTimeout(2500);
          await save(p, `town-${n}-${lens}-${light}`);
        }
      }
      await p.evaluate(() => window.__qoti.setHour(null));
    };
    const panel = (p, id) => p.evaluate((i) => window.__qoti.openPanel(i), id);

    let p = await at('posted');
    await panel(p, 'charter');
    await fourWays(p, 'charter-posted');
    await p.close();

    p = await at('claimed,offer');
    await panel(p, 'charter');
    await fourWays(p, 'charter-claimed');
    await panel(p, 'trial');
    await fourWays(p, 'trial');
    await panel(p, 'balances');
    await p.getByTestId('contracts').scrollIntoViewIfNeeded();
    await fourWays(p, 'contract-offer');
    await p.close();

    p = await at('claimed,peaceful');
    await panel(p, 'trial');
    await fourWays(p, 'trial-muster');
    await p.close();

    p = await at('sealed');
    await p.getByTestId('era-card').waitFor({ timeout: 60_000 });
    await fourWays(p, 'era-card');
    await p.getByTestId('era-card-board').click();
    await fourWays(p, 'charter-sealed');
    await panel(p, 'chronicle');
    await fourWays(p, 'chronicle-chapter');
    await panel(p, null);
    for (const lens of ['ledger', 'hearth']) {
      await p.evaluate((l) => window.__qoti.setLens(l), lens);
      await p.getByTestId('overlays').click();
      await p.getByTestId('overlay-smoke').click();
      await p.waitForTimeout(2500);
      await save(p, `town-smoke-${lens}`);
    }
    await p.evaluate(() => (window.__qoti.ui().overlay.value = 'off'));

    // A district drawn beside the Town Hall, then its book.
    await p.evaluate(() => window.__qoti.setLens('ledger'));
    await p.getByTestId('tool-district').click();
    const hall = await p.evaluate(() => {
      const b = window.__qoti.mirror().buildings.get(window.__qoti.buildingsOf('town-hall')[0]);
      window.__qoti.focusTile(b.x, b.z, 18);
      return [b.x, b.z];
    });
    await p.waitForTimeout(1500);
    const spot = (dx, dz) =>
      p.evaluate(([x, z]) => window.__qoti.screenOf(x, z), [hall[0] + dx, hall[1] + dz]);
    const a = await spot(-3, -3);
    const b = await spot(3, 3);
    await p.mouse.move(a.x, a.y);
    await p.mouse.down();
    await p.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 });
    await p.mouse.move(b.x, b.y, { steps: 4 });
    await p.mouse.up();
    await p.waitForTimeout(1500);
    await fourWays(p, 'district-brush');
    await panel(p, 'districts');
    await fourWays(p, 'districts-book');
    await p.close();
  },

  async stills() {
    // A wide frame on the High preset, the menu hidden, each frame given time to develop; then a
    // WebP small enough to ship (the browser encodes it, so nothing more needs installing).
    for (const light of ['day', 'dusk']) {
      const p = await page([1920, 1080]);
      await p.goto(`${opts.base}/?backdrop=live&titleLight=${light}&quality=high`);
      await p.locator('.title-backdrop[data-backdrop="live"]').waitFor({ timeout: 180_000 });
      await p.addStyleTag({ content: '.tf-surface, .title-still { visibility: hidden !important; }' });
      await p.waitForTimeout(20_000);
      const png = await p.screenshot({ type: 'png' });
      const webp = await p.evaluate(async (b64) => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = 1600;
        c.height = 900;
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        return c.toDataURL('image/webp', 0.72).split(',')[1];
      }, png.toString('base64'));
      const file = join(root, 'apps/client/src/app/title/stills', `${light}.webp`);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, Buffer.from(webp, 'base64'));
      console.log(`  ${file} (${Math.round(Buffer.from(webp, 'base64').length / 1024)} KB)`);
      await p.close();
    }
  },
};

for (const s of opts.scenes) {
  console.log(`${s}: ${SCENES[s]}`);
  await run[s]();
}
await browser.close();
