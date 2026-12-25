// Where the card fits, from the numbers the toolbar really has (measured in the grown village).
import { describe, expect, it } from 'vitest';
import { CORNER, roomFor } from './room';

const at = (over: Partial<Parameters<typeof roomFor>[0]>) =>
  roomFor({ w: 1280, h: 720, row: { left: 323, top: 629 }, tray: null, scale: 1, ...over });

describe('the room for the card', () => {
  it('lies beside the toolbar on a small laptop, in both lenses, and never touches it', () => {
    for (const left of [323, 353]) {
      const r = at({ row: { left, top: 629 } });
      expect(r).toMatchObject({ bottom: CORNER.bottom, covered: false, narrow: false });
      expect(CORNER.left + r.width).toBeLessThanOrEqual(left - 10);
      expect(r.width).toBeGreaterThanOrEqual(CORNER.least);
    }
  });

  it('takes its full width where there is more, and grows with the size of the interface', () => {
    expect(at({ w: 1440, h: 900, row: { left: 403, top: 809 } }).width).toBe(CORNER.most);
    expect(at({ w: 2000, h: 1100, row: { left: 640, top: 1000 }, scale: 1.25 }).width).toBe(375);
  });

  it('gives way to a tray that needs the corner, and only to one that does', () => {
    expect(at({ tray: { left: 215, top: 367 } }).covered).toBe(true);
    expect(at({ w: 1600, h: 900, row: { left: 483, top: 809 }, tray: { left: 375, top: 540 } }).covered).toBe(
      false,
    );
  });

  it('lies over the toolbar on a narrow window, within its edges', () => {
    const r = at({ w: 390, h: 780, row: { left: 10, top: 680 } });
    expect(r.narrow).toBe(true);
    expect(r.width).toBeLessThanOrEqual(390 - CORNER.left * 2);
    expect(780 - r.bottom).toBeLessThan(680);
    expect(at({ w: 390, h: 780, row: { left: 10, top: 680 }, tray: { left: 10, top: 400 } }).covered).toBe(
      true,
    );
  });

  it('says where a strip can lie on the tray that took the corner', () => {
    const r = at({ w: 1024, h: 600, row: { left: 196, top: 509 }, tray: { left: 93, top: 452 } });
    expect(r).toMatchObject({ narrow: true, covered: true });
    expect(600 - r.onTray!).toBeLessThan(452);
    expect(600 - r.onTray!).toBeGreaterThan(436);
    expect(at({}).onTray).toBeUndefined();
  });

  it('stands clear of the map as well where a narrow window brings them together', () => {
    const phone = { w: 390, h: 780, row: { left: 10, top: 680 } };
    const r = at({ ...phone, map: { left: 226, top: 552 } });
    expect(780 - r.bottom).toBeLessThan(552);
    // Beside a map that is out of its way it keeps its place.
    expect(at({ w: 1000, h: 700, row: { left: 196, top: 609 }, map: { left: 836, top: 472 } }).bottom).toBe(
      101,
    );
    expect(at({ map: { left: 1116, top: 492 } }).bottom).toBe(CORNER.bottom);
  });

  it('takes all the room there is where nothing is laid out', () => {
    expect(at({ row: null })).toEqual({ width: 300, bottom: 12, covered: false, narrow: false });
    expect(at({ row: { left: 0, top: 0 } }).covered).toBe(false);
  });
});
