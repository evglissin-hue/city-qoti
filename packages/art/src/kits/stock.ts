// How a beast of the farm is put together: its trunk, its neck and its head each cast from masses of their own
// (kits/form.ts), all three lit by the field of the whole beast, so that a neck runs into a shoulder and a poll into
// a neck with nothing to show where. A kind says what its masses are and where its parts hang (`StockBuild`); what it
// wears and how it is painted is its own file's (cattle.ts, sheep.ts, horses.ts, yardBeasts.ts).
import { neckRun } from '../flex';
import type { V3 } from '../geometry';
import type { QuadLegs } from '../quadGait';
import { grazePose, type AnimalArt } from './animals';
import type { Hide } from './coat';
import { cast, form, once, spine, type Field, type Mass, type Skin } from './form';
import { legMasses, type LegMeasures, type QuadLimbs } from './limbs';

/** A part's spine at a make: its points back to front, how its ends are closed (`spine`), and the slices round it. */
export interface Run {
  path: V3[];
  back: number[];
  front: number[];
  seg: number;
  turn?: number;
}

export interface StockBuild {
  /** Its skins are kept under this name. */
  key: string;
  /** `haunch`: with the thigh's full shape in the trunk too (far, where the leg has none of its own). */
  trunk: (haunch: boolean) => Mass[];
  neck: Mass[];
  head: Mass[];
  /** The head is made where a grown one stands, and set on at this size with the first point on the second. */
  headSet?: { k: number; from: V3; to: V3 };
  /** How softly the neck runs into the trunk and the head into the neck (tiles, default 0.045 and 0.03). */
  soft?: [root: number, poll: number];
  /** What lies on the trunk and the neck: wool. */
  rough?: (f: Field, near: boolean) => Field;
  spines: Record<'far' | 'near', { trunk: Run; neck: Run; head: Run }>;
  legs: QuadLegs;
  measures: LegMeasures;
  /** Where the thigh and the shoulder stay on the trunk (y, z). */
  hip: [number, number];
  blade: [number, number];
  /** The neck's root, its length and way to the poll, and the lip (where the head is made). */
  root: V3;
  run: { length: number; way: number };
  lip: V3;
  /** How far the poll gives back when it grazes (rad). */
  open?: number;
  tail: { root: V3; length: number };
  stride: number;
  pace: number;
  shadow: number;
}

export interface Forms {
  trunk: Skin;
  neck: Skin;
  head: Skin;
  /** The field of the whole beast but its head, for the light on whatever else is laid on it. */
  light: Field;
  bodyField: Field;
  neckField: Field;
  /** The head's field in the place the head is made in, and in the beast's. */
  headField: Field;
  headThere: Field;
}

const HERE = { k: 1, from: [0, 0, 0] as V3, to: [0, 0, 0] as V3 };

/** The skins of a build at a make, cast once and painted for every breed. */
export function stockForms(b: StockBuild, near: boolean): Forms {
  return once(`${b.key}:${near}`, () => {
    const rough = b.rough ?? ((f: Field): Field => f);
    const bodyField = rough(form(b.trunk(!near)), near);
    const neckField = rough(form(b.neck), near);
    const headField = form(b.head);
    const { k, from, to } = b.headSet ?? HERE;
    const headThere: Field = (x, y, z) =>
      headField(x / k, (y - to[1]) / k + from[1], (z - to[2]) / k + from[2]) * k;
    const [root, poll] = b.soft ?? [0.045, 0.03];
    const whole = form([
      { d: rough(form(b.trunk(true)), near), k: 0 },
      { d: neckField, k: root },
    ]);
    const legs = form(legMasses(b.legs, b.measures));
    const light: Field = (x, y, z) => Math.min(whole(x, y, z), legs(x, y, z));
    // The head and the neck's end are one form to the light, in either's place.
    const joined = form([
      { d: neckField, k: 0 },
      { d: headThere, k: poll },
    ]);
    const runs = b.spines[near ? 'near' : 'far'];
    const over = (f: Field, r: Run, lit: Field): Skin =>
      cast(f, spine(r.path, r.back, r.front), { seg: r.seg, turn: r.turn, light: lit });
    return {
      bodyField,
      neckField,
      headField,
      headThere,
      light,
      trunk: over(bodyField, runs.trunk, light),
      neck: over(neckField, runs.neck, (x, y, z) => Math.min(light(x, y, z), joined(x, y, z))),
      head: over(
        headField,
        runs.head,
        (x, y, z) => joined(x * k, (y - from[1]) * k + to[1], (z - from[2]) * k + to[2]) / k,
      ),
    };
  });
}

/** Draws a head in the place it is made in, set on the beast. */
export function onHead(h: Hide, b: StockBuild, draw: () => void): void {
  const { k, from, to } = b.headSet ?? HERE;
  h.within(k, from, to, draw);
}

/** The parts of a beast as the renderer takes them, hung where its build says. */
export function stockArt(
  b: StockBuild,
  parts: { body: Hide; head: Hide; tail: Hide },
  limbs: QuadLimbs,
): AnimalArt {
  const run = neckRun(b.run.length, b.run.way);
  const { k, from, to } = b.headSet ?? HERE;
  const muzzle: V3 = [0, (b.lip[1] - from[1]) * k + to[1], (b.lip[2] - from[2]) * k + to[2]];
  return {
    body: parts.body.build(),
    head: parts.head.build(),
    leg: limbs.whole,
    hips: b.legs.map((l) => [...l.pivot] as V3),
    neck: b.root,
    stride: b.stride,
    pace: b.pace,
    shadow: b.shadow,
    quad: { legs: b.legs, limbs },
    tail: parts.tail.build(),
    tailRoot: b.tail.root,
    tailWhip: { length: b.tail.length, way: -Math.PI / 2 },
    poll: { at: [0, 0], way: 0, band: 0, run },
    ...grazePose(b.root, run, muzzle, b.open ?? -0.34),
  };
}
