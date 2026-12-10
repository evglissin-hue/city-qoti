// P9J: the gallery's sheets of the things people do (contact sheets of the motions and their props,
// and close shots). Start the gallery first (`npx vite --port 5300 --strictPort` in apps/gallery),
// then: QOTI_CHROMIUM=/opt/pw-browsers/chromium node apps/client/e2e/p9j-gallery.mjs [name ...]
// Each sheet is `?scene=motion&sheet=motions&list=...`; QOTI_OUT puts them elsewhere than the docs.
import { chromium } from '@playwright/test';

const base = process.env.QOTI_GALLERY ?? 'http://localhost:5300';
const out = process.env.QOTI_OUT ?? 'docs/build/screenshots';

/** name: [query, width, height] */
const SHEETS = {
  'p9j-sheet-field': ['list=sow,hoe,scythe,bind&bare=0', 1280, 1100],
  'p9j-sheet-tools': ['list=cast,chop,saw,draw&bare=0', 1280, 1100],
  'p9j-sheet-hands': ['list=scatter,pour,snip,warm&bare=0', 1280, 1100],
  'p9j-sheet-rest': ['list=sleep,sleepflat,eat,sip&bare=0', 1280, 1100],
  'p9j-sheet-greet': ['list=hatlift,nod,browse,fiddler&bare=0&wear=cap', 1280, 1100],
  'p9j-sheet-child': ['list=scatter,draw,eat,nod&bare=0&who=child', 1280, 1100],
  'p9j-sheet-elder': ['list=cast,pour,sleep,sip&bare=0&who=elder', 1280, 1100],
};

const pick = process.argv.slice(2);
const browser = await chromium.launch({
  ...(process.env.QOTI_CHROMIUM ? { executablePath: process.env.QOTI_CHROMIUM } : {}),
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
try {
  for (const [name, [query, width, height]] of Object.entries(SHEETS)) {
    if (pick.length > 0 && !pick.includes(name)) continue;
    const page = await browser.newPage({ viewport: { width, height } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await page.goto(`${base}/?scene=motion&sheet=motions&hud=0&${query}`);
    await page.waitForTimeout(Number(process.env.QOTI_WAIT ?? 9000));
    await page.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 85 });
    console.log(name, errors.length > 0 ? `errors: ${errors.slice(0, 3).join(' | ')}` : 'ok');
    await page.close();
  }
} finally {
  await browser.close();
}
