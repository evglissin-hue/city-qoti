import { expect, test } from '@playwright/test';
import { waitLive } from './helpers';

// P6C: the closer camera. The wheel, rolled in over a street of the grown village, brings the view
// down to street level (4.5 tiles, the gaze lifted toward the horizon); the camera never goes below
// the ground or a roof on the way in or round a full turn; the frame stays inside the budget; at
// rest the camera settles (the still frame is Medium's; p6c-shots.mjs reads it there); and the
// wheel rolled out goes back to the familiar view.

const QUERY = '?debug&clean&quality=low&noguide&fixture=grown';

/** The debug hooks this spec reads, beyond the typed ones. */
interface Hooks {
  p5eSpots(): { home: [number, number]; homeYaw: number } | null;
  look(x: number, z: number, distance: number, turn?: number, tilt?: number): void;
  renderer(): { rig: { rotateBy(yaw: number, pitch: number): void; look: { yaw: number } } };
  stats(): { drawCalls: number; triangles: number; mode: string } | null;
}

interface Pose {
  distance: number;
  y: number;
  clear: number;
  below: number;
}

test('the wheel comes down to street level and back out, never inside a roof', async ({ page }) => {
  test.setTimeout(600_000);
  await page.goto(`/${QUERY}`);
  await waitLive(page);
  const spot = await page.evaluate(() => (window.__qoti as unknown as Hooks).p5eSpots());
  expect(spot).not.toBeNull();
  // Before a home door, facing it across the open ground in front (the shots' street camera).
  await page.evaluate(
    ([x, z, yaw]) => {
      const q = window.__qoti as unknown as Hooks;
      q.look(x - 0.5, z - 0.5, 40, yaw - q.renderer().rig.look.yaw, 0);
    },
    [spot!.home[0], spot!.home[1], spot!.homeYaw] as const,
  );
  const pose = () =>
    page.evaluate((): Pose => {
      const q = window.__qoti as unknown as {
        renderer(): {
          camera: { position: { x: number; y: number; z: number }; matrixWorld: { elements: number[] } };
          rig: { look: { distance: number }; obstacleTop: ((x: number, z: number) => number | null) | null };
        };
        mirror(): { size: number; layers: { height: Uint8Array } };
      };
      const r = q.renderer();
      const c = r.camera;
      const m = q.mirror();
      const tx = Math.floor(c.position.x);
      const tz = Math.floor(c.position.z);
      const ground = (m.layers.height[tz * m.size + tx] ?? 0) * 0.5;
      const roof = r.rig.obstacleTop?.(tx, tz) ?? null;
      // A camera looks down its -Z axis: the view's tilt below level is asin of the axis's y.
      const below = (Math.asin(c.matrixWorld.elements[9]!) * 180) / Math.PI;
      return {
        distance: r.rig.look.distance,
        y: c.position.y,
        clear: Math.max(ground, roof ?? ground),
        below,
      };
    });
  const box = page.locator('canvas').first();
  const b = (await box.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  let worst = Infinity;
  for (let i = 0; i < 30; i++) {
    await page.mouse.wheel(0, -240);
    await page.waitForTimeout(80);
    const p = await pose();
    worst = Math.min(worst, p.y - p.clear);
  }
  await page.waitForTimeout(1500);
  const near = await pose();
  expect(near.distance).toBeCloseTo(4.5, 1);
  // Looking out over the street toward the horizon, well under the old 30 degrees.
  expect(near.below).toBeLessThan(15);
  expect(worst).toBeGreaterThan(0.05);
  // A full turn at street level: still clear of every roof.
  for (let i = 0; i < 12; i++) {
    await page.evaluate(() => {
      (window.__qoti as unknown as Hooks).renderer().rig.rotateBy(Math.PI / 6, 0);
    });
    await page.waitForTimeout(250);
    const p = await pose();
    expect(p.y - p.clear).toBeGreaterThan(0.05);
  }
  // Inside the budget (Medium's 300 draws and 3 M triangles; this is Low), and at rest the still
  // frame holds.
  await page.waitForTimeout(5000);
  const st = await page.evaluate(() => {
    const s = (window.__qoti as unknown as Hooks).stats();
    return { draws: s?.drawCalls ?? 0, tris: s?.triangles ?? 0, mode: s?.mode ?? '' };
  });
  expect(st.draws).toBeLessThan(300);
  expect(st.tris).toBeLessThan(3_000_000);
  // Low draws no still frame (it is Medium's); here the camera itself must come to rest.
  expect(st.mode).not.toBe('');
  const a = await pose();
  await page.waitForTimeout(500);
  const b2 = await pose();
  expect(b2.y).toBe(a.y);
  expect(b2.distance).toBe(a.distance);
  // And back out to the familiar view.
  for (let i = 0; i < 30; i++) {
    await page.mouse.wheel(0, 240);
    await page.waitForTimeout(60);
  }
  await page.waitForTimeout(1500);
  const far = await pose();
  expect(far.distance).toBeGreaterThan(30);
  expect(far.below).toBeGreaterThan(29);
});
