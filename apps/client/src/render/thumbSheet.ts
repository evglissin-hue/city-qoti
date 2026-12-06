/**
 * Picker portraits are drawn into the cells of one sheet and read back together (thumbnails.ts):
 * one wait on the GPU process per sheet, where each portrait's own image used to cost one. Where
 * pages share a software GPU (the two-seat specs on CI) a wait can last the other page's whole
 * frame, and the decor picker's 61 portraits took a partner nearly two minutes.
 */

/** A sheet of `cols` by `rows` square cells of `size` pixels, cell 0 at the top left. */
export interface SheetShape {
  readonly cols: number;
  readonly rows: number;
  readonly size: number;
}

/**
 * Where cell `index` sits in the drawing buffer, in WebGL's terms (x and y from the bottom left),
 * for `setViewport` and `setScissor`.
 */
export function cellRect(shape: SheetShape, index: number): { x: number; y: number } {
  const col = index % shape.cols;
  const row = Math.floor(index / shape.cols);
  return { x: col * shape.size, y: (shape.rows - 1 - row) * shape.size };
}

/**
 * Cell `index`'s pixels from `pixels` (the whole sheet as `readPixels` returns it: rows from the
 * bottom, color premultiplied by alpha, as the canvas holds it), as an image's rows from the top
 * with straight alpha, the way `ImageData` and a PNG want them.
 */
export function cellPixels(
  shape: SheetShape,
  pixels: Uint8Array,
  index: number,
): Uint8ClampedArray<ArrayBuffer> {
  const { size } = shape;
  const width = shape.cols * size;
  const { x, y } = cellRect(shape, index);
  const out = new Uint8ClampedArray(size * size * 4);
  for (let r = 0; r < size; r++) {
    // Image row r (from the top) is buffer row y + size - 1 - r (from the bottom).
    let from = ((y + size - 1 - r) * width + x) * 4;
    let to = r * size * 4;
    for (let c = 0; c < size; c++, from += 4, to += 4) {
      const a = pixels[from + 3]!;
      out[to + 3] = a;
      if (a === 0) continue;
      if (a === 255) {
        out[to] = pixels[from]!;
        out[to + 1] = pixels[from + 1]!;
        out[to + 2] = pixels[from + 2]!;
      } else {
        const k = 255 / a;
        out[to] = pixels[from]! * k;
        out[to + 1] = pixels[from + 1]! * k;
        out[to + 2] = pixels[from + 2]! * k;
      }
    }
  }
  return out;
}
