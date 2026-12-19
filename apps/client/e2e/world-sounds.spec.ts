import { expect, test } from '@playwright/test';
import { waitLive } from './helpers';

// P7A (docs/build/cycle-p7a-world-sounds.md): down at the street of the grown village the layers'
// sound spots are heard (the walkers' footsteps first of all), and with every recorded sound blocked
// they stay silent without a complaint while the beds play from the synth; the audio update stays
// under 1.5 ms. (A new hamlet at six has nobody out of doors yet.)
/** The debug hooks this spec reads, beyond the typed ones. */
interface Hooks {
  mirror(): { agents: { latest: Float32Array } };
  look(x: number, z: number, distance: number, turn?: number, tilt?: number): void;
  audio: { playing(): { spots: { key: string }[] } | null };
}

test('the street is heard, and silent without its files, with no errors', async ({ page }) => {
  test.setTimeout(420_000);
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED|ERR_BLOCKED/.test(m.text()))
      errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/audio/sound/**', (r) => r.abort());
  await page.goto('/?debug&clean&quality=low&noguide&fixture=grown&audio');
  await waitLive(page);
  const vp = page.viewportSize()!;
  await page.mouse.click(vp.width / 2, vp.height / 2);
  await expect.poll(() => page.evaluate(() => window.__qoti.audio.state())).toBe('running');
  // Down to the street over whoever is out walking, again as they move on.
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const q = window.__qoti as unknown as Hooks;
          const f = q.mirror().agents.latest;
          // The first walker (anim 1 walk, 2 carry).
          for (let o = 0; o + 8 <= f.length; o += 8)
            if (f[o + 5] === 1 || f[o + 5] === 2) {
              q.look(f[o + 1]!, f[o + 2]!, 4.5, 0, 0);
              break;
            }
          return (q.audio.playing()?.spots ?? []).map((s) => s.key);
        }),
      { timeout: 90_000, intervals: [2000] },
    )
    .toContainEqual(expect.stringMatching(/^steps:/));
  const now = await page.evaluate(() => window.__qoti.audio.playing());
  expect(now?.ambience.every((a) => !a.recorded)).toBe(true);
  // The cost is the mean of the engine's last 60 updates. The first mix at a new spot pays once for
  // what runs or is asked for there the first time (about 6 ms on SwiftShader; a second street costs
  // under 2.5 ms), and a starved headless page runs only about 2.5 updates a second where a browser
  // runs 10, so the window holds the arrival for a while. Read it once the street has settled.
  await expect
    .poll(() => page.evaluate(() => window.__qoti.audio.cost()), { timeout: 60_000, intervals: [3000] })
    .toBeLessThan(1.5);
  expect(errors).toEqual([]);
});
