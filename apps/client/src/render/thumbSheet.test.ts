import { describe, expect, it } from 'vitest';
import { cellPixels, cellRect, type SheetShape } from './thumbSheet';

const shape: SheetShape = { cols: 2, rows: 2, size: 2 };

/** A 4 by 4 sheet as readPixels returns it: buffer pixel (x, y from the bottom) is red x * 10, green y * 10. */
function sheet(): Uint8Array {
  const px = new Uint8Array(4 * 4 * 4);
  for (let y = 0; y < 4; y++)
    for (let x = 0; x < 4; x++) {
      const i = (y * 4 + x) * 4;
      px[i] = x * 10;
      px[i + 1] = y * 10;
      px[i + 3] = 255;
    }
  return px;
}

/** Red and green of an image's pixel (column c, row r from the top). */
const at = (img: Uint8ClampedArray, c: number, r: number) => [img[(r * 2 + c) * 4], img[(r * 2 + c) * 4 + 1]];

describe('cellRect', () => {
  it('lays cells out from the top left, in WebGL terms', () => {
    expect([0, 1, 2, 3].map((i) => cellRect(shape, i))).toEqual([
      { x: 0, y: 2 },
      { x: 2, y: 2 },
      { x: 0, y: 0 },
      { x: 2, y: 0 },
    ]);
  });
});

describe('cellPixels', () => {
  it("cuts a cell out of the sheet and turns it the image's way up", () => {
    const px = sheet();
    // Cell 0 is the sheet's top left: buffer rows 3 and 2, columns 0 and 1.
    const top = cellPixels(shape, px, 0);
    expect(at(top, 0, 0)).toEqual([0, 30]);
    expect(at(top, 1, 0)).toEqual([10, 30]);
    expect(at(top, 0, 1)).toEqual([0, 20]);
    // Cell 3 is the bottom right: buffer rows 1 and 0, columns 2 and 3.
    const corner = cellPixels(shape, px, 3);
    expect(at(corner, 0, 0)).toEqual([20, 10]);
    expect(at(corner, 1, 1)).toEqual([30, 0]);
  });

  it('turns premultiplied color into straight alpha, and leaves the empty clear', () => {
    const px = new Uint8Array(4 * 4 * 4);
    // Buffer pixel (0, 3) is cell 0's top left: half covered, premultiplied.
    px.set([64, 32, 0, 128], (3 * 4 + 0) * 4);
    const img = cellPixels(shape, px, 0);
    expect([...img.slice(0, 4)]).toEqual([128, 64, 0, 128]);
    expect([...img.slice(4, 8)]).toEqual([0, 0, 0, 0]);
  });
});
