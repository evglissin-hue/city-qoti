// The pen reads edges from depth, and a plane has none, however it lies and at whatever size the frame is drawn.
import { describe, expect, it } from 'vitest';
import { PEN, PEN_GLSL, penLooks, penUniforms, setPen } from './pen';
import { RESOLUTION_STEPS } from './resolution';

const VIEW = { near: 0.5, far: 2000, distance: 48, fov: 30, width: 1280, height: 800, night: 0, strength: 1 };

describe('the pen on flat ground', () => {
  it('draws no line at any step of the dynamic resolution, on any screen', () => {
    // Before, a frame drawn at 0.85 of the canvas read itself for one of the two neighbors on every
    // seventh row or so, and a meadow was ruled like lined paper while the camera moved.
    for (const distance of [5, 18, 48, 135])
      for (const height of [500, 800, 1037])
        for (const canvas of [1, 1.5, 2])
          for (const step of RESOLUTION_STEPS) {
            const u = penUniforms();
            setPen(u, { ...VIEW, distance, height });
            const rows = Math.round(height * canvas);
            const size = Math.round(height * step);
            for (let row = 0; row < rows; row++) {
              const [down, at, up] = penLooks((row + 0.5) / rows, size, u.uPenPx.value.y);
              // Depth is an affine of the row on a plane: its second difference is zero when the looks are even.
              expect(up - at).toBe(at - down);
              expect(up).toBeGreaterThan(at);
            }
          }
  });

  it('steps as wide as the pen when the frame has the texels for it', () => {
    const u = penUniforms();
    setPen(u, VIEW);
    const [, at, up] = penLooks(0.5, 1600, u.uPenPx.value.y);
    expect(up - at).toBe(Math.round(PEN.width[1] * 2) || 2);
    // The shader takes its steps the same way.
    expect(PEN_GLSL).toContain('floor(uPenPx * size + 0.5)');
    expect(PEN_GLSL).toContain('floor(uv * size) + 0.5');
  });
});

describe('the pen by the view', () => {
  it('is quieter from far off and turns blue by night', () => {
    const near = penUniforms();
    const far = penUniforms();
    setPen(near, { ...VIEW, distance: 12 });
    setPen(far, { ...VIEW, distance: 170 });
    expect(far.uPenWeight.value.x).toBeLessThan(near.uPenWeight.value.x);
    expect(far.uPenWeight.value.y).toBe(0);
    const night = penUniforms();
    setPen(night, { ...VIEW, night: 1 });
    expect(night.uPenInk.value.z).toBeGreaterThan(night.uPenInk.value.x);
    setPen(night, { ...VIEW, strength: 0 });
    expect(night.uPenWeight.value.x).toBe(0);
  });
});
