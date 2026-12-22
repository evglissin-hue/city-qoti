// Lamps lit one at a time with the sim held, then the era turned under the lit street (a script, not
// a spec): what each step costs the still frame. The lights layer's debug lamplight scene is posed
// lamp by lamp at rest on its street (`lamp-round.mjs` plays the same scene from a running clock,
// where the sim's own supplies view replaces the scene's at the evening's settling). A step records
// the lamps lit, their light (the era they burn), the light map's redraws and their milliseconds
// (`?debug` logs each), still frames, shadow renders and the fewest samples of the developing
// picture seen on the way: a lamp folds into the picture, so the samples never drop to 0, the map
// is redrawn once a step however many lamps change, and only the era's turn, which swaps the
// street's furniture, renders the shadows again. Needs the client dev server (`npm run dev`;
// QOTI_CLIENT_PORT, 5230 by default):
//   QOTI_CHROMIUM=/opt/pw-browsers/chromium node tools/measure/lamp-steps.mjs
// Env: QOTI_LAMPS (lamps lit singly before the rest of the street, 6), QOTI_QUALITY (medium),
// QOTI_QUERY (more URL parameters), QOTI_SHOT (a path for a picture of the gas-lit street at the end).
import { chromium } from '@playwright/test';

const base = `http://localhost:${process.env.QOTI_CLIENT_PORT ?? 5230}`;
const quality = process.env.QOTI_QUALITY ?? 'medium';
const more = process.env.QOTI_QUERY ? `&${process.env.QOTI_QUERY}` : '';
const browser = await chromium.launch({
  ...(process.env.QOTI_CHROMIUM ? { executablePath: process.env.QOTI_CHROMIUM } : {}),
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1250, height: 800 } });
const redraws = [];
page.on('console', (m) => {
  const t = m.text();
  const hit = /light map: (\d+) discs, (\d+) draws, ([\d.]+) ms/.exec(t);
  if (hit) redraws.push({ discs: Number(hit[1]), draws: Number(hit[2]), ms: Number(hit[3]) });
  else if (m.type() === 'error') console.log('console:', t);
});
await page.route('**/api/**', (r) => r.abort());
await page.goto(
  // `simhour=19`: the fixture's sim run on to the evening, so a lamp reached at 18:15 is lit now.
  `${base}/?debug&fixture=village&clean&fixedres&noguide&quality=${quality}&season=summer&day=3&weather=clear&simhour=19${more}`,
);
await page.waitForFunction(() => window.__qoti?.status() === 'live', null, { timeout: 240000 });
await page.addStyleTag({ content: '.game-ui { display: none !important; }' });
await page.evaluate(() => window.__qoti.submit({ t: 'time.setSpeed', speed: 0 }));
const HOUR = 18.25;
const info = await page.evaluate((hour) => {
  const r = window.__qoti.renderer();
  const lights = r.layers.find((l) => l.id === 'lights');
  window.__sc = lights.showcase();
  window.__sc.pose({ hour, lit: 0, lamplighter: false });
  window.__qoti.setHour(20);
  const [x, z] = window.__sc.street;
  window.__qoti.look(x, z, 16, 1.94 - r.rig.look.yaw, 0);
  return { lamps: window.__sc.lamps.length, tick: window.__qoti.clock().tick };
}, HOUR);
console.log('scene', JSON.stringify(info));

const read = () =>
  page.evaluate(() => {
    const r = window.__qoti.renderer();
    const st = window.__qoti.stats();
    const lights = r.layers.find((l) => l.id === 'lights');
    const mine = new Set(window.__sc.lamps);
    return {
      lit: lights.lit().lamps.filter((id) => mine.has(id)).length,
      eras: [...new Set([...lights.eras()].filter(([id]) => mine.has(id)).map(([, e]) => e))].join(','),
      map: r.env.lightMapRevision,
      still: st.stillRenders,
      shadow: st.shadowRenders,
      samples: st.samples ?? 0,
      goal: st.sampleGoal ?? 0,
      mode: st.mode ?? '',
    };
  });
/** Waits for the developed picture at rest, watching for the fewest samples on the way. */
async function develop(limit = 240) {
  let low = Infinity;
  let s = await read();
  for (let i = 0; i < limit * 4; i++) {
    s = await read();
    low = Math.min(low, s.samples);
    if (s.mode === 'idle' && s.goal > 0 && s.samples >= s.goal) break;
    await page.waitForTimeout(250);
  }
  return { ...s, low };
}
let last = await develop();
console.log('developed', JSON.stringify(last));
console.log(
  '| Step | Lamps lit | Light | Light map redraws | Redraw ms | Still frames | Shadow renders | Fewest samples | Developed |',
);
console.log('|---|---|---|---|---|---|---|---|---|');
const step = async (name, act) => {
  const logged = redraws.length;
  await act();
  const s = await develop();
  const ms = redraws
    .slice(logged)
    .map((r) => r.ms.toFixed(2))
    .join(', ');
  console.log(
    `| ${name} | ${s.lit} | ${s.eras} | ${s.map - last.map} | ${ms} | ${s.still - last.still} | ${s.shadow - last.shadow} | ${s.low} | ${s.samples} of ${s.goal} |`,
  );
  last = s;
};
const pose = (lit) =>
  page.evaluate(([hour, n]) => window.__sc.pose({ hour, lit: n, lamplighter: false }), [HOUR, lit]);
const upTo = Math.min(info.lamps, Number(process.env.QOTI_LAMPS ?? 6));
for (let n = 1; n <= upTo; n++) await step(`lamp ${n}`, () => pose(n));
await step('the rest of the street', () => pose(info.lamps));
// The era turns under the lit street (a week ago, so the lamps take it at once): one recolor.
await step('the era turns', () =>
  page.evaluate(() => {
    const m = window.__qoti.mirror();
    const today = Math.floor((m.tick.value + 1200) / 4800);
    m.apply({
      t: m.lastTurn.value,
      events: [
        { e: 'era.changed', v: { era: 'steam', since: today - 8, opens: { hearth: [], ledger: [] } } },
      ],
      patches: [],
    });
  }),
);
await step('all out', () => pose(0));
for (let n = 1; n <= upTo; n++) await step(`gas lamp ${n}`, () => pose(n));
if (process.env.QOTI_SHOT) await page.screenshot({ path: process.env.QOTI_SHOT });
const ms = redraws.map((r) => r.ms).sort((a, b) => a - b);
console.log(
  `\nredraws logged ${ms.length}: ms min ${ms[0]?.toFixed(2)} median ${ms[Math.floor(ms.length / 2)]?.toFixed(2)} max ${ms.at(-1)?.toFixed(2)} (discs ${redraws.at(-1)?.discs})`,
);
await browser.close();
