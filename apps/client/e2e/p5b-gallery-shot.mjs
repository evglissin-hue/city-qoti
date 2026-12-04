// P5B: a gallery shot of the trees: node apps/client/e2e/p5b-gallery-shot.mjs <name> "<query>" [w h]
// (the gallery on QOTI_GALLERY_PORT, 5174; QOTI_OUT moves the output folder).
import { chromium } from '@playwright/test';
const [name, query, w = '1366', h = '768'] = process.argv.slice(2);
const port = process.env.QOTI_GALLERY_PORT ?? 5174;
const out = process.env.QOTI_OUT ?? 'docs/build/screenshots';
const browser = await chromium.launch({
  executablePath: process.env.QOTI_CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
page.on('pageerror', (e) => console.error('pageerror', e.message));
page.on('console', (m) => m.type() === 'error' && console.error('console', m.text().slice(0, 600)));
await page.goto(`http://localhost:${port}/?${query}`);
await page.waitForTimeout(3000);
await page.addStyleTag({ content: 'body > *:not(canvas){display:none !important}' });
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 82 });
await browser.close();
