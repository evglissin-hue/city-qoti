// P4E: a gallery shot of the trees (the game's foliage material): node p4e-gallery-shot.mjs <name> "<query>" [w h]
import { chromium } from '@playwright/test';
const [name, query, w = '1366', h = '768'] = process.argv.slice(2);
const port = process.env.QOTI_GALLERY_PORT ?? 5175;
const browser = await chromium.launch({
  executablePath: '/opt/pw-browsers/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
page.on('pageerror', (e) => console.error('pageerror', e.message));
page.on('console', (m) => m.type() === 'error' && console.error('console', m.text()));
await page.goto(`http://localhost:${port}/?${query}`);
await page.waitForTimeout(3000);
await page.addStyleTag({ content: 'body > *:not(canvas){display:none !important}' });
await page.waitForTimeout(800);
await page.screenshot({ path: `docs/build/screenshots/p4e-${name}.jpg`, type: 'jpeg', quality: 82 });
await browser.close();
