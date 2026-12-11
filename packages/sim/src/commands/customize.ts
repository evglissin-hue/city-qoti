// build.customize (C3B): paint and details, docs/spec/10-world-and-building.md, Customization
// phase 1. Swatch ids come from content (packages/content/src/swatches.ts), never from art. Each
// field is optional; null clears it back to the kit default (false turns a detail off). Any change marks the building
// handmade. Window boxes count as a small flower piece for charm, so the charm chunk is marked.
// `windowFlowers` picks their bloom color (art only; 'mixed' is the default mix).
// P9H: `dressing` (homes only) and `tune` (the bandstand only) are looks, not work: a change of
// only those leaves `handmade` alone, so a dressed street still climbs the P1 ladder, and costs nothing.
import { content, type SwatchGroup } from '@qoti/content';
import { MAX_SIGN_CHARS } from '../constants';
import type { BuildingCustom, RejectReason } from '../contracts';
import { buildingRect, isHomeDef } from '../conditions/geo';
import { windowBoxesOn } from '../rules/windowBoxes';
import { findById } from '../state/entities';
import { markCharmDirty, markCharmSoon } from '../systems/hearth/charm/dirty';
import { buildingView } from '../view';
import type { HandlerFor } from './util';

const SWATCH_FIELDS: readonly [
  field: 'wall' | 'roof' | 'roofMaterial' | 'accent' | 'windowFlowers',
  group: SwatchGroup,
][] = [
  ['wall', 'wall'],
  ['roof', 'roof'],
  ['roofMaterial', 'roofMaterial'],
  ['accent', 'accent'],
  ['windowFlowers', 'flowers'],
];
const FLAG_FIELDS = ['windowBoxes', 'shutters', 'chimney'] as const;
const KNOWN = new Set<string>([
  'wall',
  'roof',
  'roofMaterial',
  'accent',
  'windowFlowers',
  'windowBoxes',
  'shutters',
  'chimney',
  'sign',
  'dressing',
  'tune',
]);
/** P9H: the seasonal dressing a home can be told to wear, and the bandstand's programs. */
const DRESSINGS: ReadonlySet<string> = new Set(['plain', 'door', 'front']);
const TUNES: ReadonlySet<string> = new Set(['airs', 'reels', 'waltzes', 'rest']);
/** The fields that are only a look: changing them alone does not make a building handmade. */
const LOOKS: ReadonlySet<string> = new Set(['dressing', 'tune']);

const SWATCHES = new Map<SwatchGroup, Set<string>>();
for (const s of content.swatches) {
  let set = SWATCHES.get(s.group);
  if (!set) SWATCHES.set(s.group, (set = new Set()));
  set.add(s.id);
}

/** Printable sign text: no control characters, trimmed, 1 to MAX_SIGN_CHARS long. */
function signText(v: string): string | null {
  const s = v.trim();
  if (s.length === 0 || s.length > MAX_SIGN_CHARS) return null;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 32 || c === 127) return null;
  }
  return s;
}

function validateCustom(custom: BuildingCustom): RejectReason | null {
  // Unknown fields are ignored (never stored); at least one known field must be present.
  let present = 0;
  for (const k of KNOWN) if ((custom as Record<string, unknown>)[k] !== undefined) present++;
  if (present === 0) return 'INVALID';
  for (const [field, group] of SWATCH_FIELDS) {
    const v = custom[field];
    if (v === undefined || v === null) continue;
    if (typeof v !== 'string' || !SWATCHES.get(group)?.has(v)) return 'INVALID';
  }
  for (const field of FLAG_FIELDS) {
    const v = custom[field];
    if (v !== undefined && v !== null && typeof v !== 'boolean') return 'INVALID';
  }
  const sign = custom.sign;
  if (sign !== undefined && sign !== null && (typeof sign !== 'string' || signText(sign) === null))
    return 'INVALID';
  const dressing = custom.dressing;
  if (
    dressing !== undefined &&
    dressing !== null &&
    (typeof dressing !== 'string' || !DRESSINGS.has(dressing))
  )
    return 'INVALID';
  const tune = custom.tune;
  if (tune !== undefined && tune !== null && (typeof tune !== 'string' || !TUNES.has(tune))) return 'INVALID';
  return null;
}

export const customize: HandlerFor<'build.customize'> = {
  type: 'build.customize',
  validate(state, _seat, cmd) {
    if (typeof cmd.custom !== 'object' || cmd.custom === null || Array.isArray(cmd.custom)) return 'INVALID';
    const bad = validateCustom(cmd.custom);
    if (bad) return bad;
    const b = findById(state.buildings, cmd.id);
    if (!b) return 'NOT_FOUND';
    // P9H: dressing is for homes, a program for the bandstand.
    const def = content.buildingById.get(b.def);
    if (cmd.custom.dressing !== undefined && !isHomeDef(def)) return 'INVALID';
    if (cmd.custom.tune !== undefined && b.def !== 'bandstand') return 'INVALID';
    return null;
  },
  apply(state, _seat, cmd, ctx) {
    const b = findById(state.buildings, cmd.id)!;
    const custom: Record<string, string | boolean> = { ...(b.custom ?? {}) };
    const def = content.buildingById.get(b.def);
    const before = windowBoxesOn(b, def);
    // Fixed field order, so the stored object has the same key order on every machine.
    for (const [field] of SWATCH_FIELDS) apply1(custom, field, cmd.custom[field]);
    for (const field of FLAG_FIELDS) apply1(custom, field, cmd.custom[field]);
    const sign = cmd.custom.sign;
    apply1(custom, 'sign', typeof sign === 'string' ? signText(sign) : sign);
    apply1(custom, 'dressing', cmd.custom.dressing);
    apply1(custom, 'tune', cmd.custom.tune);
    const ordered: Record<string, string | boolean> = {};
    let fields = 0;
    for (const k of KNOWN) {
      if (custom[k] === undefined) continue;
      ordered[k] = custom[k]!;
      fields++;
    }
    if (fields > 0) b.custom = ordered;
    else delete b.custom;
    let work = false;
    for (const k of KNOWN)
      if (!LOOKS.has(k) && (cmd.custom as Record<string, unknown>)[k] !== undefined) work = true;
    if (work) b.handmade = true;
    ctx.events.push({ e: 'building.updated', b: buildingView(b) });
    if (windowBoxesOn(b, def) !== before) {
      markCharmDirty(state, buildingRect(b));
      markCharmSoon(state);
    }
  },
};

function apply1(
  custom: Record<string, string | boolean>,
  field: string,
  v: string | boolean | null | undefined,
): void {
  if (v === undefined) return;
  if (v === null) delete custom[field];
  else custom[field] = v;
}
