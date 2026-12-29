// How a beast of the farm is put together: its trunk, its neck and its head each cast from masses of their own
// (kits/form.ts), all three lit by the field of the whole beast, so that a neck runs into a shoulder and a poll into
// a neck with nothing to show where. A kind says what its masses are and where its parts hang (`StockBuild`); what it
// wears and how it is painted is its own file's (cattle.ts, sheep.ts, horses.ts, yardBeasts.ts).
import { neckRun } from '../flex';
import type { V3 } from '../geometry';
import type { QuadLegs } from '../quadGait';
import { chinPose, grazePose, type AnimalArt } from './animals';
import type { Hide } from './coat';
import { Makings, type Steps } from '../making';
import { casting, form, moved, nearer, spine, type Field, type Mass, type Skin } from './form';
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
  /** How dark the hollows of both are painted (default 1; wool lets the light in, and a nape opens when it grazes). */
  shade?: number;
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
  /** How much of the angle at its poll it keeps at the grass, where the head comes nearly into line with the neck (rad). */
  bow?: number;
  /** How far its lip is over the ground when its chin lies on it (tiles, default 0.006: a pig has jowls under it). */
  chin?: number;
  /** Where the tail grows, its length, and the way it goes (rad in the yz plane from +z up; default straight down). */
  tail: { root: V3; length: number; way?: number };
  /** What a leg goes on into over its pivots, near (kits/limbs.ts). */
  thigh?: Mass[];
  shoulder?: Mass[];
  stride: number;
  pace: number;
  shadow: number;
  /** How far the jaw drops as it chews (tiles; default a share of the neck's length). */
  jaw?: number;
  young?: boolean;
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
const FORMS = new Makings(
  (b: StockBuild, near: boolean) => `${b.key}:${near}`,
  function* (b, near): Steps<Forms> {
    const rough = b.rough ?? ((f: Field): Field => f);
    const bodyField = rough(form(b.trunk(!near)), near);
    const neckField = rough(form(b.neck), near);
    const headField = form(b.head);
    const { k, from, to } = b.headSet ?? HERE;
    const headThere = moved(headField, k, from, to);
    const [root, poll] = b.soft ?? [0.045, 0.03];
    const whole = form([
      { d: rough(form(b.trunk(true)), near), k: 0 },
      { d: neckField, k: root },
    ]);
    const light = nearer(whole, form(legMasses(b.legs, b.measures)));
    // The head and the neck's end are one form to the light, in either's place.
    const joined = form([
      { d: neckField, k: 0 },
      { d: headThere, k: poll },
    ]);
    const runs = b.spines[near ? 'near' : 'far'];
    const over = (f: Field, r: Run, lit: Field, shade?: number): Steps<Skin> =>
      casting(f, spine(r.path, r.back, r.front), { seg: r.seg, turn: r.turn, light: lit, shade });
    const trunk = yield* over(bodyField, runs.trunk, light, b.shade);
    yield;
    const neck = yield* over(neckField, runs.neck, nearer(light, joined), b.shade);
    yield;
    const head = yield* over(headField, runs.head, moved(joined, 1 / k, to, from));
    return { bodyField, neckField, headField, headThere, light, trunk, neck, head };
  },
);
export const stockForms = (b: StockBuild, near: boolean): Steps<Forms> => FORMS.of(b, near).wait();

/** The young of a build that is not made apart: its size, how far it stands up on longer legs, and its head's size. */
export interface Young {
  key: string;
  k: number;
  lift: number;
  head: number;
  legs: QuadLegs;
  measures: LegMeasures;
  stride: number;
  pace: number;
  shadow: number;
}

/** A build made small: the same masses, on legs of its own, with a head too big for it. */
export function youngOf(b: StockBuild, o: Young): StockBuild {
  const { k, lift } = o;
  const put = (p: V3): V3 => [p[0], p[1] * k + lift, p[2] * k];
  const two = ([y, z]: [number, number]): [number, number] => [y * k + lift, z * k];
  // (A leg's own middle is not its mother's at `k`: what lies over it moves with it.)
  const small = (list: readonly Mass[], from = 0, to = 0): Mass[] =>
    list.map((m) => ({ ...m, k: m.k * k, d: moved(m.d, k, [from, 0, 0], [to, lift, 0]) }));
  const run = (r: Run): Run => ({ ...r, path: r.path.map(put) });
  const make = (s: StockBuild['spines']['near']): StockBuild['spines']['near'] => ({
    trunk: run(s.trunk),
    neck: run(s.neck),
    head: s.head,
  });
  const [y, z] = [Math.sin(b.run.way) * b.run.length, Math.cos(b.run.way) * b.run.length];
  const poll: V3 = [0, b.root[1] + y, b.root[2] + z];
  const [side, own] = [b.legs[2].pivot[0], o.legs[2].pivot[0]];
  return {
    ...b,
    ...o,
    young: true,
    jaw: b.jaw && b.jaw * o.head,
    trunk: (haunch) => small(b.trunk(haunch)),
    neck: small(b.neck),
    head: b.head,
    headSet: { k: o.head, from: poll, to: put(poll) },
    soft: b.soft ? [b.soft[0] * k, b.soft[1] * k] : [0.045 * k, 0.03 * k],
    spines: { near: make(b.spines.near), far: make(b.spines.far) },
    thigh: b.thigh && small(b.thigh, side, own),
    shoulder: b.shoulder && small(b.shoulder, b.legs[0].pivot[0], o.legs[0].pivot[0]),
    hip: two(b.hip),
    blade: two(b.blade),
    root: put(b.root),
    run: { length: b.run.length * k, way: b.run.way },
    tail: { ...b.tail, root: put(b.tail.root), length: b.tail.length * k },
    chin: b.chin && b.chin * o.head,
  };
}

/** Draws a head in the place it is made in, set on the beast. */
export function onHead(h: Hide, b: StockBuild, draw: Steps<unknown>): Steps<void> {
  const { k, from, to } = b.headSet ?? HERE;
  return h.placing(k, from, to, draw);
}

/** How high each build's belly hangs. */
const bellies = new Map<string, number>();

/** The parts of a beast as the renderer takes them, hung where its build says. */
export function* stockArt(
  b: StockBuild,
  parts: { body: Hide; head: Hide; tail: Hide },
  limbs: QuadLimbs,
  /** Which of the pied breeds' hides it wears (coatPaint.ts, `PIED_HIDES`), if it wears one. */
  pied?: number,
): Steps<AnimalArt> {
  const run = neckRun(b.run.length, b.run.way);
  const { k, from, to } = b.headSet ?? HERE;
  const muzzle: V3 = [0, (b.lip[1] - from[1]) * k + to[1], (b.lip[2] - from[2]) * k + to[2]];
  const { length, way } = b.run;
  const poll: V3 = [0, b.root[1] + Math.sin(way) * length, b.root[2] + Math.cos(way) * length];
  let belly = bellies.get(b.key);
  if (belly === undefined) {
    const { trunk } = yield* stockForms(b, false);
    bellies.set(b.key, (belly = Math.min(...trunk.flatMap((ring) => ring.map((q) => q.p[1])))));
  }
  yield;
  const [graze, grazePoll] = grazePose(b.root, run, way, muzzle, poll, b.bow ?? 0.2);
  const body = parts.body.build();
  yield;
  const head = parts.head.build();
  yield;
  return {
    body,
    head,
    leg: limbs.whole,
    hips: b.legs.map((l) => [...l.pivot] as V3),
    neck: b.root,
    stride: b.stride,
    pace: b.pace,
    shadow: b.shadow,
    quad: { legs: b.legs, limbs },
    tail: parts.tail.build(),
    tailRoot: b.tail.root,
    tailWhip: { length: b.tail.length, way: b.tail.way ?? -Math.PI / 2 },
    poll: { at: [0, 0], way: 0, band: 0, run },
    graze,
    grazePoll,
    chin: chinPose(b.root, run, muzzle, belly + (b.chin ?? 0.006)),
    jaw: b.jaw ?? b.run.length * 0.04,
    belly,
    pied: pied === undefined ? undefined : { breed: pied, young: !!b.young },
  };
}
