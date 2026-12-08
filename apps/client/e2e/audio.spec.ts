import { expect, test } from '@playwright/test';
import { DEBUG_QUERY, waitLive } from './helpers';
import { AUDIO_SEED } from './seeds';
import type * as Mixbus from '../src/audio/mixbus';
import { phaseOf } from '../src/audio/director';
import { START_HOUR } from '@qoti/sim';
import { eraOf } from '../src/audio/tracks';
import { TRACKS } from '../src/audio/tracks.data';

// The starting valley is a hamlet at START_HOUR: its first piece is recorded when the library has
// one for that era and time of day.
const OPENS_RECORDED = TRACKS.some(
  (t) => t.kind === 'piece' && t.era === eraOf(0) && t.phase === phaseOf(START_HOUR),
);

// P7B: once the library has the title's theme, the first click on the title wakes the context for it,
// and the valley's engine then starts without a second gesture (after the theme's 3 s fade).
const HAS_THEME = TRACKS.some((t) => t.kind === 'theme');

// C5G acceptance: the title screen loads no audio; the first click in the valley starts the
// context; the sliders change the bus gains; nothing complains in the console.
test('sound starts on the first gesture and follows the sliders', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const w = window as unknown as { __audioContexts: number; AudioContext: typeof AudioContext };
    w.__audioContexts = 0;
    const Real = w.AudioContext;
    w.AudioContext = class extends Real {
      constructor(opts?: AudioContextOptions) {
        super(opts);
        w.__audioContexts++;
      }
    };
  });
  // Sound files, the engine chunk and the render worker; the few small glue modules (the settings
  // store, the silent stub) ride with the app.
  const audioRequests: string[] = [];
  page.on('request', (r) => {
    if (/\.(m4a|ogg|mp3|wav)(\?|$)|audio\/engine|engine-[\w-]+\.js|render\.worker/.test(r.url()))
      audioRequests.push(r.url());
  });

  // Automated browsers are silent unless the page asks for sound.
  await page.goto(`/${DEBUG_QUERY}&audio`);
  await expect(page.getByTestId('new-solo')).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __audioContexts: number }).__audioContexts)).toBe(
    0,
  );
  expect(audioRequests).toEqual([]);

  // A known valley, whose first piece has recordings to fetch (seeds.ts says why a random one may not).
  await page.getByTestId('new-solo').click();
  await page.locator('details.tf-more-options').evaluate((d) => ((d as HTMLDetailsElement).open = true));
  await page.getByTestId('seed').fill(AUDIO_SEED);
  await page.getByTestId('found-valley').click();
  await waitLive(page);
  if (!HAS_THEME) {
    // Entering the valley is not yet a gesture inside it: still silent, nothing loaded.
    expect(await page.evaluate(() => window.__qoti.audio.state())).toBe('none');
    expect(audioRequests).toEqual([]);
  }

  // A click on the valley itself (the middle of the view is always open ground or sky).
  const vp = page.viewportSize()!;
  await page.mouse.click(vp.width / 2, vp.height / 2);
  await expect.poll(() => page.evaluate(() => window.__qoti.audio.state())).toBe('running');
  // The engine and its render worker are their own chunks, fetched only now.
  expect(audioRequests.some((u) => /engine|render\.worker/.test(u))).toBe(true);
  // Cues render in the worker and come back.
  await expect.poll(() => page.evaluate(() => window.__qoti.audio.pending()), { timeout: 20_000 }).toBe(0);

  const before = await page.evaluate(() => window.__qoti.audio.gains());
  expect(before!.music).toBeGreaterThan(0);
  await page.getByTestId('menu-open').click();
  await page.getByTestId('settings-open').click();
  await page.getByTestId('volume-music').fill('20');
  await expect
    .poll(async () => (await page.evaluate(() => window.__qoti.audio.gains()))!.music)
    .toBeLessThan(before!.music);
  await page.getByTestId('mute').check();
  await expect
    .poll(async () => {
      const g = (await page.evaluate(() => window.__qoti.audio.gains()))!;
      return g.music + g.ambience + g.effects;
    })
    .toBe(0);
  await page.getByTestId('mute').uncheck();

  // The ambience follows the camera: something is heard in the starting valley.
  await expect
    .poll(() => page.evaluate(() => window.__qoti.audio.playing()?.ambience.length ?? 0), { timeout: 20_000 })
    .toBeGreaterThan(0);
  // After a short quiet the first piece plays, its recorded instruments (VSCO-2 CE) fetched only
  // for the notes it needs.
  await expect
    .poll(() => page.evaluate(() => window.__qoti.audio.playing()?.music ?? ''), { timeout: 40_000 })
    .not.toBe('');
  if (OPENS_RECORDED) expect(audioRequests.some((u) => /\/audio\/music\/.+\.m4a/.test(u))).toBe(true);
  else expect(audioRequests.some((u) => /\/audio\/samples\/\w+\/[\w-]+\.m4a/.test(u))).toBe(true);
  // Main-thread audio work stays far under its 0.3 ms a frame (it runs ten times a second).
  expect(await page.evaluate(() => window.__qoti.audio.cost())).toBeLessThan(1.5);
  expect(errors).toEqual([]);
});

// M1: a recorded piece that cannot load never stops the music: a composed piece plays in its place.
test('music still plays when the recorded files cannot be fetched', async ({ page }) => {
  test.skip(!OPENS_RECORDED, 'no recorded piece for the starting hour yet');
  await page.route('**/audio/music/**', (r) => r.abort());
  await page.goto(`/${DEBUG_QUERY}&audio`);
  await page.getByTestId('new-solo').click();
  await page.locator('details.tf-more-options').evaluate((d) => ((d as HTMLDetailsElement).open = true));
  await page.getByTestId('seed').fill(AUDIO_SEED);
  await page.getByTestId('found-valley').click();
  await waitLive(page);
  const vp = page.viewportSize()!;
  await page.mouse.click(vp.width / 2, vp.height / 2);
  await expect.poll(() => page.evaluate(() => window.__qoti.audio.state())).toBe('running');
  // The file fails at once, so the composed piece stands in after the opening breath.
  await expect
    .poll(() => page.evaluate(() => window.__qoti.audio.playing()?.music ?? ''), { timeout: 40_000 })
    .not.toBe('');
  expect(await page.evaluate(() => window.__qoti.audio.playing()?.recorded)).toBe(false);
});

// M1 (E5): recorded sounds that cannot load never silence the valley: the synth beds and cues stand
// in, the ambience plays and a cue plays, with no errors from the page.
test('ambience and cues still play when the recorded sounds cannot be fetched', async ({ page }) => {
  const errors: string[] = [];
  // A blocked file is a failed request the browser logs itself; only the page's own errors count.
  page.on('console', (m) => {
    if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED|ERR_BLOCKED/.test(m.text()))
      errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/audio/sound/**', (r) => r.abort());
  await page.goto(`/${DEBUG_QUERY}&audio`);
  await page.getByTestId('new-solo').click();
  await page.locator('details.tf-more-options').evaluate((d) => ((d as HTMLDetailsElement).open = true));
  await page.getByTestId('seed').fill(AUDIO_SEED);
  await page.getByTestId('found-valley').click();
  await waitLive(page);
  const vp = page.viewportSize()!;
  await page.mouse.click(vp.width / 2, vp.height / 2);
  await expect.poll(() => page.evaluate(() => window.__qoti.audio.state())).toBe('running');
  // The ambience plays from the synth (after the recordings' few seconds of waiting, if any).
  await expect
    .poll(() => page.evaluate(() => window.__qoti.audio.playing()?.ambience.length ?? 0), { timeout: 20_000 })
    .toBeGreaterThan(0);
  await page.evaluate(() => window.__qoti.audio.cue('bell'));
  const now = await page.evaluate(() => window.__qoti.audio.playing());
  expect(now?.ambience.every((a) => !a.recorded)).toBe(true);
  expect(now?.shots).toEqual([]);
  expect(errors).toEqual([]);
});

// Mix and master: the master chain (glue compressor, limiter, soft clipper) holds a very loud signal
// under -1 dBFS and passes a quiet one at about unity. Runs the real chain in an OfflineAudioContext.
test('the master chain keeps peaks under -1 dBFS and quiet music near unity', async ({ page }) => {
  await page.goto(`/${DEBUG_QUERY}`);
  const r = await page.evaluate(async () => {
    // A path the dev server serves, held in a variable so the type checker does not try to resolve it.
    const mixbusUrl = '/src/audio/mixbus.ts';
    const { buildMasterChain } = (await import(/* @vite-ignore */ mixbusUrl)) as typeof Mixbus;
    async function run(amp: number, freq: number): Promise<{ peak: number; rms: number }> {
      const rate = 48000;
      const ctx = new OfflineAudioContext(2, rate * 3, rate);
      const input = buildMasterChain(ctx);
      const buf = ctx.createBuffer(2, rate * 3, rate);
      for (let c = 0; c < 2; c++) {
        const d = buf.getChannelData(c);
        for (let i = 0; i < d.length; i++)
          d[i] =
            amp *
            (Math.sin((2 * Math.PI * freq * i) / rate) +
              0.5 * Math.sin((2 * Math.PI * freq * 2.7 * i) / rate));
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(input);
      src.start();
      const out = (await ctx.startRendering()).getChannelData(0);
      let peak = 0;
      let sum = 0;
      let n = 0;
      for (let i = rate; i < out.length; i++) {
        peak = Math.max(peak, Math.abs(out[i]!));
        sum += out[i]! * out[i]!;
        n++;
      }
      return { peak, rms: Math.sqrt(sum / n) };
    }
    const quietIn = 0.02;
    const quiet = await run(quietIn, 440);
    // The test signal's own rms is amp * sqrt(0.5 + 0.125).
    return {
      quietGainDb: 20 * Math.log10(quiet.rms / (quietIn * Math.sqrt(0.625))),
      loud: (await run(4, 440)).peak,
      louder: (await run(40, 110)).peak,
    };
  });
  console.log('master chain', JSON.stringify(r));
  expect(Math.abs(r.quietGainDb)).toBeLessThan(1.5);
  const ceiling = Math.pow(10, -1 / 20) + 1e-4;
  expect(r.loud).toBeLessThanOrEqual(ceiling);
  expect(r.louder).toBeLessThanOrEqual(ceiling);
});
