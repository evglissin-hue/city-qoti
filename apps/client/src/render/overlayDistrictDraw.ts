// The district wash (docs/spec/13-ledger.md, Districts): while the district brush is out, every
// district's tiles wear its own tint, so a seat sees where one quarter ends and the next begins. The
// tint of a district is a function of its id alone, so the brush's chips, the Districts book and the
// wash on the ground agree, and so do both seats.

/**
 * One tint a district id, 1 to 15 (content's `districts.max`), as sRGB hex. Okabe and Ito's eight
 * first, then lighter and darker turns of them, ordered so neighbors in the list (districts drawn one
 * after another, which tend to border each other) differ in lightness as well as in hue.
 */
export const DISTRICT_TINTS: readonly number[] = [
  0xe69f00, 0x56b4e9, 0x009e73, 0xcc79a7, 0xf0e442, 0x0072b2, 0xd55e00, 0x8fbf8f, 0x7a5fa8, 0xf2b8a0,
  0x3f7f6f, 0xb8a04a, 0x9fc5e8, 0xa0522d, 0x6f6f9f,
];

/** A district's tint as a number (0 for no district or an id past the list). */
export function districtTintValue(id: number): number {
  return id >= 1 && id <= DISTRICT_TINTS.length ? DISTRICT_TINTS[id - 1]! : 0;
}

/** A district's tint as CSS ("#e69f00"), for the brush's chips and the Districts book. */
export function districtTint(id: number): string {
  return `#${districtTintValue(id).toString(16).padStart(6, '0')}`;
}
