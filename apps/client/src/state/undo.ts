// Per-seat undo (docs/spec/16-coop.md, Guardrails): each client keeps its own last UNDO_DEPTH
// accepted commands with their inverses. Undo submits the inverse as a new command. The client
// first checks that the target still looks the way the command left it (CHANGED otherwise); the
// sim rejects the inverse if anything else moved on.
import { signal } from '@preact/signals';
import { content, type DistrictPolicyId } from '@qoti/content';
import {
  MAP_SIZE,
  PENNIES_PER_COIN,
  treeSpecies,
  UNDO_DEPTH,
  type BuildingCustom,
  type BuildingView,
  type CarrierRule,
  type Command,
  type DistrictView,
  type PlacePriority,
  type RejectReason,
  type RoadKind,
  type SeasonPlanInput,
  type SeatId,
  type TreeSpecies,
  type Turn,
} from '@qoti/sim';
import type { Mirror, MirrorChange } from './mirror';
import { contractAnswer } from './undoContracts';

export interface UndoEntry {
  /** What undoing does, for the toast ("Undid the cottage"). */
  label: string;
  inverse: Command[];
  /** True while the world still looks the way the command left it. */
  intact(m: Mirror): boolean;
  /** Earthworks: the last command seq and turn folded in, so one gesture is one undo. */
  group?: { seq: number; turn: number; heights: Map<number, number> };
  /** Commands sent together as one gesture (`UndoStack.groupNext`, a dressed street): one undo. */
  batch?: number;
}

/** What a command needs remembered from before it ran, to build its inverse later. */
type Before =
  | { t: 'none' }
  | { t: 'buildings'; views: BuildingView[] }
  | { t: 'decor'; views: { def: string; fx: number; fz: number; rot: number }[] }
  | { t: 'tiles'; values: number[] }
  | { t: 'note'; text: string; x: number; z: number }
  | { t: 'custom'; values: BuildingCustom }
  | { t: 'flag'; value: boolean }
  /** A street's or place's own name as it stood ('' when it wore the generated one). */
  | { t: 'name'; value: string }
  /** The carrier's terms for the family, and its purse, as they stood. */
  | { t: 'carrier'; rule: CarrierRule; sell: boolean; reserve: number; budget: number; places: boolean }
  /** A place's priority as it stood (absent reads 'normal'). */
  | { t: 'priority'; value: PlacePriority }
  | { t: 'plan'; plan: SeasonPlanInput }
  /** Each painted tile's district as it stood, and whether the district had a row at all. */
  | { t: 'districtTiles'; existed: boolean; olds: number[] }
  /** A district's policy, style and whether a restyle was under way, as they stood. */
  | { t: 'districtRow'; policy: DistrictPolicyId | null; style: string | null; restyling: boolean }
  /** A removed district: its row, its tiles, and the id its tiles take when it comes back. */
  | { t: 'districtGone'; row: DistrictView; tiles: [number, number][]; backId: number };

interface Pending {
  seq: number;
  cmd: Command;
  before: Before;
  /** Turn that carried the command, once seen. */
  turn: number;
  /** Turn when submitted, to give up on commands that never show up. */
  since: number;
  /** The gesture it was sent in, and what undoing the gesture is called. */
  batch?: { id: number; label: string };
}

const ROAD_VALUE: Record<RoadKind, number> = { path: 1, lane: 2, street: 3 };
const KIND_OF_VALUE = new Map<number, RoadKind>([
  [1, 'path'],
  [2, 'lane'],
  [3, 'street'],
]);
/** Give up on a command that has not arrived in this many turns (a resync or a lost message). */
const STALE_TURNS = 600;

const idx = (x: number, z: number) => z * MAP_SIZE + x;
const sameValue = (a: unknown, b: unknown) => (a ?? null) === (b ?? null);

function buildingName(def: string): string {
  return content.buildingById.get(def)?.name.toLowerCase() ?? 'building';
}

function decorName(def: string): string {
  return content.decorById.get(def)?.name.toLowerCase() ?? 'piece';
}

/** Commands this stack can undo, and what to remember before each runs. */
function capture(cmd: Command, m: Mirror): Before | null {
  if (cmd.t === 'agreement.accept' || cmd.t === 'agreement.decline') return { t: 'none' };
  switch (cmd.t) {
    case 'build.place':
    case 'decor.place':
    case 'decor.placeRun':
    case 'tree.plant':
    case 'note.pin':
    case 'terrain.lower':
    case 'terrain.raise':
    case 'terrain.pond':
      return { t: 'none' };
    case 'build.remove': {
      const views = cmd.ids.map((id) => m.buildings.get(id)).filter((b): b is BuildingView => !!b);
      return views.length ? { t: 'buildings', views } : null;
    }
    case 'decor.remove': {
      const views = cmd.ids
        .map((id) => m.decor.get(id))
        .filter((d) => !!d)
        .map((d) => ({ def: d.def, fx: d.fx, fz: d.fz, rot: d.rot }));
      return views.length ? { t: 'decor', views } : null;
    }
    case 'decor.move': {
      const d = m.decor.get(cmd.id);
      return d ? { t: 'decor', views: [{ def: d.def, fx: d.fx, fz: d.fz, rot: d.rot }] } : null;
    }
    case 'build.move': {
      const b = m.buildings.get(cmd.id);
      return b ? { t: 'buildings', views: [b] } : null;
    }
    case 'road.paint':
    case 'road.remove':
      return { t: 'tiles', values: cmd.tiles.map(([x, z]) => m.road(x, z)) };
    case 'tree.remove':
      return { t: 'tiles', values: cmd.tiles.map(([x, z]) => m.tree(x, z)) };
    case 'road.setEvening':
      // 1 where the tile was kept for strolling, 0 where it was not or is no road (skipped by the sim).
      return {
        t: 'tiles',
        values: cmd.tiles.map(([x, z]) => (m.road(x, z) === 0 ? -1 : m.eveningStreet(x, z) ? 1 : 0)),
      };
    case 'road.rename': {
      const st = m.streets.get(cmd.id);
      return st ? { t: 'name', value: st.renamedBy === undefined ? '' : st.name } : null;
    }
    case 'place.rename': {
      const pl = m.places.get(cmd.id);
      return pl ? { t: 'name', value: pl.renamedBy === undefined ? '' : pl.name } : null;
    }
    case 'place.setPriority': {
      const pl = m.places.get(cmd.id);
      return pl ? { t: 'priority', value: pl.priority ?? 'normal' } : null;
    }
    case 'field.paint':
    case 'field.remove':
      return { t: 'tiles', values: cmd.tiles.map(([x, z]) => fieldOwner(m, x, z)) };
    case 'note.remove': {
      const n = m.notes.get(cmd.id);
      return n ? { t: 'note', text: n.text, x: n.x, z: n.z } : null;
    }
    case 'build.customize': {
      const b = m.buildings.get(cmd.id);
      if (!b) return null;
      const values: Record<string, string | boolean | null> = {};
      for (const key of Object.keys(cmd.custom)) values[key] = b.custom?.[key] ?? null;
      return { t: 'custom', values: values as BuildingCustom };
    }
    case 'build.setPriority': {
      const b = m.buildings.get(cmd.id);
      return b ? { t: 'flag', value: b.rt?.construction?.priority ?? false } : null;
    }
    case 'build.setPaused': {
      const b = m.buildings.get(cmd.id);
      return b ? { t: 'flag', value: b.rt?.paused ?? false } : null;
    }
    case 'carrier.setRule':
    case 'carrier.setReserve':
    case 'carrier.setBudget': {
      const b = m.balances.value;
      if (!b) return null;
      const line = 'family' in cmd ? b.lines.find((l) => l.family === cmd.family) : b.lines[0];
      if (!line) return null;
      return {
        t: 'carrier',
        rule: line.rule,
        sell: line.sell,
        reserve: line.reserve,
        budget: b.budget,
        places: line.forPlaces ?? false,
      };
    }
    case 'season.setPlan': {
      // Only the answers this command changes are put back.
      const plan = m.balances.value?.plan;
      if (!plan) return null;
      const old: Record<string, unknown> = {};
      for (const key of PLAN_KEYS) if (key in cmd.plan) old[key] = plan[key];
      return { t: 'plan', plan: old as SeasonPlanInput };
    }
    case 'district.paint': {
      const layer = m.layers.district;
      if (!layer) return null;
      return {
        t: 'districtTiles',
        existed: m.districts.value.some((d) => d.id === cmd.id),
        olds: cmd.tiles.map(([x, z]) => layer[idx(x, z)]!),
      };
    }
    case 'district.setPolicy':
    case 'district.setStyle': {
      const row = m.districts.value.find((d) => d.id === cmd.id);
      return row
        ? { t: 'districtRow', policy: row.policy, style: row.style, restyling: row.restyle !== undefined }
        : null;
    }
    case 'district.rename': {
      // A district that wore its generated name goes back to it with '' (the command's contract:
      // '' brings back the generated name and forgets who named it), so it follows the town again.
      const row = m.districts.value.find((d) => d.id === cmd.id);
      return row ? { t: 'name', value: row.renamedBy === undefined ? '' : row.name } : null;
    }
    case 'district.remove': {
      const row = m.districts.value.find((d) => d.id === cmd.id);
      const layer = m.layers.district;
      if (!row || !layer) return null;
      const tiles: [number, number][] = [];
      for (let i = 0; i < layer.length; i++) {
        if (layer[i] === cmd.id) tiles.push([i % MAP_SIZE, Math.floor(i / MAP_SIZE)]);
      }
      // Back it comes under the lowest id free once it is gone, which is the id the sim will ask for.
      let backId = 0;
      for (let id = 1; id <= content.districts.max && !backId; id++) {
        if (!m.districts.value.some((d) => d.id === id && d.id !== cmd.id)) backId = id;
      }
      return backId ? { t: 'districtGone', row, tiles, backId } : null;
    }
    default:
      return null;
  }
}

/** Commands of at most 256 tiles each, for a list of tiles of any length. */
function chunks<T>(list: T[], size = 256): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/** True while a street or place still wears the name the command gave it ('' means the generated one). */
function nameIs(
  v: { name: string; generated: string; renamedBy?: SeatId } | undefined,
  asked: string,
): boolean {
  if (!v) return false;
  const want = asked.trim().replace(/\s+/g, ' ');
  if (want === '' || want === v.generated) return v.renamedBy === undefined;
  return v.renamedBy !== undefined && v.name === want;
}

/** The season plan's answers, each undone on its own. */
const PLAN_KEYS = ['reserve', 'food', 'fuel', 'deal', 'buildFirst'] as const;

function fieldOwner(m: Mirror, x: number, z: number): number {
  const layer = m.layers.fieldOwner;
  return layer && x >= 0 && z >= 0 && x < MAP_SIZE && z < MAP_SIZE ? layer[idx(x, z)]! : 0;
}

/** Groups tiles by a previous value, skipping the ones `skip` says to leave alone. */
function groupBy(tiles: [number, number][], values: number[], skip: (v: number) => boolean) {
  const groups = new Map<number, [number, number][]>();
  tiles.forEach((tile, i) => {
    const v = values[i]!;
    if (skip(v)) return;
    const list = groups.get(v) ?? [];
    list.push(tile);
    groups.set(v, list);
  });
  return groups;
}

/** Builds the inverse once a command was accepted. `change` is the update that applied it. */
function inverseOf(p: Pending, m: Mirror, change: MirrorChange, seat: SeatId): UndoEntry | null {
  const { cmd, before } = p;
  if (cmd.t === 'agreement.accept' || cmd.t === 'agreement.decline') return contractAnswer(cmd);
  switch (cmd.t) {
    case 'build.place': {
      const b = [...m.buildings.values()].find(
        (v) =>
          change.added.includes(`building:${v.id}`) &&
          v.def === cmd.def &&
          v.x === cmd.x &&
          v.z === cmd.z &&
          v.builtBy === seat,
      );
      if (!b) return null;
      return {
        label: `the ${buildingName(cmd.def)}`,
        inverse: [{ t: 'build.remove', ids: [b.id] }],
        intact: (mm) => mm.buildings.get(b.id)?.def === b.def,
      };
    }
    case 'build.remove': {
      if (before.t !== 'buildings') return null;
      const views = before.views;
      return {
        label: views.length === 1 ? `removing the ${buildingName(views[0]!.def)}` : 'the removal',
        inverse: views.map((v) => ({ t: 'build.place', def: v.def, x: v.x, z: v.z, rot: v.rot })),
        intact: (mm) => views.every((v) => !mm.buildings.has(v.id)),
      };
    }
    case 'decor.place':
    case 'decor.placeRun': {
      const ids = [...m.decor.values()]
        .filter(
          (d) =>
            change.added.includes(`decor:${d.id}`) &&
            (cmd.t === 'decor.placeRun' && cmd.pieces
              ? cmd.pieces.some((p) => p.def === d.def && p.fx === d.fx && p.fz === d.fz)
              : d.def === cmd.def) &&
            d.builtBy === seat &&
            (cmd.t === 'decor.placeRun' || (d.fx === cmd.fx && d.fz === cmd.fz)),
        )
        .map((d) => d.id);
      if (!ids.length) return null;
      return {
        label: `the ${decorName(cmd.def)}`,
        inverse: [{ t: 'decor.remove', ids }],
        intact: (mm) => ids.every((id) => mm.decor.has(id)),
      };
    }
    case 'decor.remove': {
      if (before.t !== 'decor') return null;
      const views = before.views;
      return {
        label: `removing the ${decorName(views[0]!.def)}`,
        inverse: views.map((v) => ({ t: 'decor.place', def: v.def, fx: v.fx, fz: v.fz, rot: v.rot })),
        intact: () => true,
      };
    }
    case 'decor.move': {
      if (before.t !== 'decor') return null;
      const old = before.views[0]!;
      return {
        label: `moving the ${decorName(old.def)}`,
        inverse: [{ t: 'decor.move', id: cmd.id, fx: old.fx, fz: old.fz, rot: old.rot }],
        intact: (mm) => {
          const d = mm.decor.get(cmd.id);
          return !!d && d.fx === cmd.fx && d.fz === cmd.fz && d.rot === cmd.rot;
        },
      };
    }
    case 'build.move': {
      if (before.t !== 'buildings') return null;
      const old = before.views[0]!;
      return {
        label: `moving the ${buildingName(old.def)}`,
        inverse: [{ t: 'build.move', id: cmd.id, x: old.x, z: old.z, rot: old.rot }],
        intact: (mm) => {
          const b = mm.buildings.get(cmd.id);
          return !!b && b.x === cmd.x && b.z === cmd.z && b.rot === cmd.rot;
        },
      };
    }
    case 'road.paint': {
      if (before.t !== 'tiles') return null;
      const value = ROAD_VALUE[cmd.kind];
      const changed = cmd.tiles.filter((_, i) => before.values[i] !== value);
      const values = cmd.tiles.map((_, i) => before.values[i]!).filter((v) => v !== value);
      if (!changed.length) return null;
      const inverse: Command[] = [];
      const cleared = changed.filter((_, i) => values[i] === 0);
      if (cleared.length) inverse.push({ t: 'road.remove', tiles: cleared });
      for (const [v, tiles] of groupBy(changed, values, (v) => v === 0)) {
        const kind = KIND_OF_VALUE.get(v);
        if (kind) inverse.push({ t: 'road.paint', kind, tiles });
      }
      return {
        label: `the ${cmd.kind}`,
        inverse,
        intact: (mm) => changed.every(([x, z]) => mm.road(x, z) === value),
      };
    }
    case 'road.remove': {
      if (before.t !== 'tiles') return null;
      const groups = groupBy(cmd.tiles, before.values, (v) => v === 0);
      const inverse: Command[] = [];
      for (const [v, tiles] of groups) {
        const kind = KIND_OF_VALUE.get(v);
        if (kind) inverse.push({ t: 'road.paint', kind, tiles });
      }
      if (!inverse.length) return null;
      const removed = [...groups.values()].flat();
      return {
        label: 'clearing the road',
        inverse,
        intact: (mm) => removed.every(([x, z]) => mm.road(x, z) === 0),
      };
    }
    case 'road.setEvening': {
      if (before.t !== 'tiles') return null;
      // Only road tiles whose mark really flipped go back; they all share one old state.
      const flipped = cmd.tiles.filter((_, i) => before.values[i] === (cmd.on ? 0 : 1));
      if (!flipped.length) return null;
      return {
        label: 'the evening street',
        inverse: [{ t: 'road.setEvening', tiles: flipped, on: !cmd.on }],
        intact: (mm) => flipped.every(([x, z]) => mm.eveningStreet(x, z) === cmd.on),
      };
    }
    case 'road.rename': {
      if (before.t !== 'name') return null;
      const was = before.value;
      return {
        label: 'the rename',
        // cmd.t, not a literal: the real senders are the inspectors, and this one is not.
        inverse: [{ t: cmd.t, id: cmd.id, name: was }],
        intact: (mm) => nameIs(mm.streets.get(cmd.id), cmd.name),
      };
    }
    case 'place.rename': {
      if (before.t !== 'name') return null;
      const was = before.value;
      return {
        label: 'the rename',
        inverse: [{ t: cmd.t, id: cmd.id, name: was }],
        intact: (mm) => nameIs(mm.places.get(cmd.id), cmd.name),
      };
    }
    case 'place.setPriority': {
      if (before.t !== 'priority') return null;
      const name = m.places.get(cmd.id)?.name ?? 'the place';
      return {
        label:
          cmd.priority === 'keep'
            ? `keeping ${name} first`
            : cmd.priority === 'rest'
              ? `letting ${name} rest`
              : `taking ${name} as it comes`,
        inverse: [{ t: 'place.setPriority', id: cmd.id, priority: before.value }],
        intact: (mm) => (mm.places.get(cmd.id)?.priority ?? 'normal') === cmd.priority,
      };
    }
    case 'terrain.lower':
    case 'terrain.raise': {
      // Raising is lowering's inverse. The coins are not refunded.
      const heights = new Map<number, number>();
      for (const [x, z] of cmd.tiles) heights.set(idx(x, z), m.height(x, z));
      return {
        label: 'the earthworks',
        inverse: [{ t: cmd.t === 'terrain.raise' ? 'terrain.lower' : 'terrain.raise', tiles: cmd.tiles }],
        intact: (mm) =>
          [...heights].every(([i, h]) => mm.height(i % MAP_SIZE, Math.floor(i / MAP_SIZE)) === h),
        group: { seq: p.seq, turn: p.turn, heights },
      };
    }
    case 'terrain.pond':
      // A dig is taken back by filling it in (1 coin a tile; the dig's coins are not refunded).
      // The fill itself has no undo on purpose: it would dig again and charge the dig's price twice.
      return {
        label: 'the pond',
        inverse: [{ t: 'terrain.fill', tiles: cmd.tiles }],
        intact: (mm) => cmd.tiles.every(([x, z]) => mm.water(x, z) === 3),
      };
    case 'tree.plant':
      return {
        label: 'the tree',
        inverse: [{ t: 'tree.remove', tiles: [[cmd.x, cmd.z]] }],
        intact: (mm) => mm.tree(cmd.x, cmd.z) !== 0,
      };
    case 'tree.remove': {
      if (before.t !== 'tiles') return null;
      const inverse: Command[] = [];
      const felled: [number, number][] = [];
      cmd.tiles.forEach(([x, z], i) => {
        const v = before.values[i]!;
        const species = content.trees.find((t) => t.species === treeSpecies(v));
        if (!v || !species) return;
        felled.push([x, z]);
        inverse.push({ t: 'tree.plant', species: species.id as TreeSpecies, x, z });
      });
      if (!inverse.length) return null;
      return {
        label: felled.length === 1 ? 'felling the tree (it comes back as a sapling)' : 'felling the trees',
        inverse,
        intact: (mm) => felled.every(([x, z]) => mm.tree(x, z) === 0),
      };
    }
    case 'note.pin': {
      const n = [...m.notes.values()].find(
        (v) => change.added.includes(`note:${v.id}`) && v.x === cmd.x && v.z === cmd.z && v.by === seat,
      );
      if (!n) return null;
      return {
        label: 'the note',
        inverse: [{ t: 'note.remove', id: n.id }],
        intact: (mm) => mm.notes.has(n.id),
      };
    }
    case 'note.remove': {
      if (before.t !== 'note') return null;
      return {
        label: 'removing the note',
        inverse: [{ t: 'note.pin', x: before.x, z: before.z, text: before.text }],
        intact: () => true,
      };
    }
    case 'field.paint': {
      if (before.t !== 'tiles') return null;
      const fresh = cmd.tiles.filter((_, i) => before.values[i] !== cmd.farm);
      const prev = cmd.tiles.map((_, i) => before.values[i]!).filter((v) => v !== cmd.farm);
      if (!fresh.length) return null;
      const inverse: Command[] = [];
      const cleared = fresh.filter((_, i) => prev[i] === 0);
      if (cleared.length) inverse.push({ t: 'field.remove', tiles: cleared });
      for (const [farm, tiles] of groupBy(fresh, prev, (v) => v === 0)) {
        inverse.push({ t: 'field.paint', farm, tiles });
      }
      return {
        label: 'the field',
        inverse,
        intact: (mm) => fresh.every(([x, z]) => fieldOwner(mm, x, z) === cmd.farm),
      };
    }
    case 'field.remove': {
      if (before.t !== 'tiles') return null;
      const groups = groupBy(cmd.tiles, before.values, (v) => v === 0);
      if (!groups.size) return null;
      const removed = [...groups.values()].flat();
      return {
        label: 'clearing the field',
        inverse: [...groups].map(([farm, tiles]) => ({ t: 'field.paint', farm, tiles }) as Command),
        intact: (mm) => removed.every(([x, z]) => fieldOwner(mm, x, z) === 0),
      };
    }
    case 'build.customize': {
      if (before.t !== 'custom') return null;
      const set = cmd.custom as Record<string, unknown>;
      return {
        label: `the new look for the ${buildingName(m.buildings.get(cmd.id)?.def ?? '')}`,
        inverse: [{ t: 'build.customize', id: cmd.id, custom: before.values }],
        intact: (mm) => {
          const b = mm.buildings.get(cmd.id);
          return !!b && Object.keys(set).every((k) => sameValue(b.custom?.[k], set[k]));
        },
      };
    }
    case 'build.setPriority': {
      if (before.t !== 'flag') return null;
      return {
        label: cmd.priority ? 'rushing the site' : 'easing off the site',
        inverse: [{ t: 'build.setPriority', id: cmd.id, priority: before.value }],
        intact: (mm) => mm.buildings.get(cmd.id)?.rt?.construction?.priority === cmd.priority,
      };
    }
    case 'build.setPaused': {
      if (before.t !== 'flag') return null;
      return {
        label: cmd.paused ? 'the pause' : 'the restart',
        inverse: [{ t: 'build.setPaused', id: cmd.id, paused: before.value }],
        intact: (mm) => (mm.buildings.get(cmd.id)?.rt?.paused ?? false) === cmd.paused,
      };
    }
    case 'carrier.setRule': {
      if (before.t !== 'carrier') return null;
      const line = (mm: Mirror) => mm.balances.value?.lines.find((l) => l.family === cmd.family);
      // A command without `places` leaves the switch alone, so its inverse does too.
      const back =
        cmd.places === undefined
          ? { t: 'carrier.setRule' as const, family: cmd.family, rule: before.rule, sell: before.sell }
          : {
              t: 'carrier.setRule' as const,
              family: cmd.family,
              rule: before.rule,
              sell: before.sell,
              places: before.places,
            };
      return {
        label:
          cmd.places !== undefined && cmd.rule === before.rule && cmd.sell === before.sell
            ? `${cmd.places ? 'buying' : 'not buying'} ${cmd.family} for places`
            : `the ${cmd.family} rule`,
        inverse: [back],
        // A view that does not say (`forPlaces` absent: R3A fills it) cannot contradict the switch.
        intact: (mm) =>
          line(mm)?.rule === cmd.rule &&
          line(mm)?.sell === cmd.sell &&
          (cmd.places === undefined ||
            line(mm)?.forPlaces === undefined ||
            line(mm)!.forPlaces === cmd.places),
      };
    }
    case 'carrier.setReserve': {
      if (before.t !== 'carrier') return null;
      return {
        label: `the ${cmd.family} reserve`,
        inverse: [{ t: 'carrier.setReserve', family: cmd.family, reserve: before.reserve }],
        intact: (mm) =>
          mm.balances.value?.lines.find((l) => l.family === cmd.family)?.reserve === cmd.reserve,
      };
    }
    case 'carrier.setBudget': {
      if (before.t !== 'carrier') return null;
      return {
        label: "the carrier's purse",
        inverse: [{ t: 'carrier.setBudget', coins: Math.round(before.budget / PENNIES_PER_COIN) }],
        intact: (mm) => mm.balances.value?.budget === cmd.coins * PENNIES_PER_COIN,
      };
    }
    case 'season.setPlan': {
      if (before.t !== 'plan') return null;
      return {
        label: 'the season plan',
        inverse: [{ t: 'season.setPlan', plan: before.plan }],
        intact: (mm) => {
          const now = mm.balances.value?.plan;
          return !!now && PLAN_KEYS.every((k) => !(k in cmd.plan) || now[k] === cmd.plan[k]);
        },
      };
    }
    case 'district.paint': {
      if (before.t !== 'districtTiles') return null;
      const target = cmd.id;
      const changed = cmd.tiles.filter((_, i) => before.olds[i] !== target);
      const olds = cmd.tiles.map((_, i) => before.olds[i]!).filter((v) => v !== target);
      if (!changed.length) return null;
      const inverse: Command[] = [];
      // A district this command made is removed again, so no empty one lingers; its tiles that
      // came from other districts then go home. Otherwise every tile goes back to what it was.
      const made = target !== 0 && !before.existed;
      if (made) inverse.push({ t: 'district.remove', id: target });
      for (const [id, tiles] of groupBy(changed, olds, (v) => made && v === 0)) {
        for (const part of chunks(tiles)) inverse.push({ t: 'district.paint', id, tiles: part });
      }
      return {
        label: made
          ? 'the new district'
          : target === 0
            ? 'taking tiles out of the district'
            : "the district's edge",
        inverse,
        intact: (mm) => changed.every(([x, z]) => mm.layers.district?.[idx(x, z)] === target),
      };
    }
    case 'district.setPolicy': {
      if (before.t !== 'districtRow') return null;
      return {
        label: "the district's policy",
        inverse: [{ t: 'district.setPolicy', id: cmd.id, policy: before.policy }],
        intact: (mm) => mm.districts.value.find((d) => d.id === cmd.id)?.policy === cmd.policy,
      };
    }
    case 'district.setStyle': {
      if (before.t !== 'districtRow') return null;
      return {
        label: cmd.restyle ? 'the restyle' : "the district's style",
        inverse: [
          {
            t: 'district.setStyle',
            id: cmd.id,
            style: before.style,
            restyle: before.restyling && before.style !== null,
          },
        ],
        intact: (mm) => {
          const row = mm.districts.value.find((d) => d.id === cmd.id);
          if (!row || row.style !== cmd.style) return false;
          return !cmd.restyle || !row.restyle || row.restyle.style === cmd.style;
        },
      };
    }
    case 'district.rename': {
      if (before.t !== 'name') return null;
      return {
        label: 'the rename',
        inverse: [{ t: cmd.t, id: cmd.id, name: before.value }],
        intact: (mm) => {
          const row = mm.districts.value.find((d) => d.id === cmd.id);
          return !!row && row.renamedBy !== undefined && row.name === cmd.name.trim().replace(/\s+/g, ' ');
        },
      };
    }
    case 'district.remove': {
      if (before.t !== 'districtGone') return null;
      const { row, tiles, backId } = before;
      // An empty district cannot come back: the sim draws one only with tiles.
      if (!tiles.length) return null;
      const inverse: Command[] = chunks(tiles).map((part) => ({
        t: 'district.paint',
        id: backId,
        tiles: part,
      }));
      if (row.renamedBy !== undefined) inverse.push({ t: 'district.rename', id: backId, name: row.name });
      if (row.policy) inverse.push({ t: 'district.setPolicy', id: backId, policy: row.policy });
      if (row.style) {
        inverse.push({
          t: 'district.setStyle',
          id: backId,
          style: row.restyle?.style ?? row.style,
          restyle: row.restyle !== undefined,
        });
      }
      return {
        label: `removing ${row.name}`,
        inverse,
        intact: (mm) =>
          !mm.districts.value.some((d) => d.id === cmd.id) && !mm.layers.district?.some((v) => v === cmd.id),
      };
    }
    default:
      return null;
  }
}

export type UndoOutcome =
  { ok: true; label: string; seqs: number[] } | { ok: false; reason: RejectReason | 'EMPTY' };

/**
 * One seat's undo stack. Feed it every submitted command (`submitted`), every turn from the room
 * (`sawTurn`) and every mirror change (`observe`); `undo` submits the latest inverse.
 */
export class UndoStack {
  private readonly entries: UndoEntry[] = [];
  private pending: Pending[] = [];
  /** Seqs of inverse commands in flight, so their rejections read as undo trouble. */
  readonly undoSeqs = new Set<number>();
  /** How many entries can be undone, for the UI. */
  readonly size = signal(0);
  /** The gesture the next `batchLeft` submitted commands belong to. */
  private batch: { id: number; label: string } | null = null;
  private batchLeft = 0;
  private batches = 0;

  constructor(
    private readonly seat: SeatId,
    private readonly depth = UNDO_DEPTH,
  ) {}

  /** Call just before submitting `cmd`; returns a token for `submitted`, or null when not undoable. */
  prepare(cmd: Command, m: Mirror): Before | null {
    const before = capture(cmd, m);
    // A district drawn in chunks: the chunks after the first find it already made, though the
    // Mirror has not heard yet, so only the first one's undo removes it.
    if (cmd.t === 'district.paint' && before?.t === 'districtTiles' && !before.existed) {
      const made = (p: Pending) =>
        p.cmd.t === 'district.paint' &&
        p.cmd.id === cmd.id &&
        p.before.t === 'districtTiles' &&
        !p.before.existed;
      if (this.pending.some(made)) before.existed = true;
    }
    return before;
  }

  submitted(seq: number, cmd: Command, before: Before, lastTurn: number): void {
    if (seq < 0) return;
    const batch = this.batchLeft > 0 && this.batch ? this.batch : undefined;
    if (batch && --this.batchLeft === 0) this.batch = null;
    this.pending.push({ seq, cmd, before, turn: 0, since: lastTurn, ...(batch ? { batch } : {}) });
  }

  /**
   * The next `count` commands submitted are one gesture (dressing a whole street): they undo
   * together, as one entry called `label`, with one Ctrl+Z. Call just before submitting them.
   */
  groupNext(count: number, label: string): void {
    this.batch = count > 0 ? { id: ++this.batches, label } : null;
    this.batchLeft = Math.max(0, count);
  }

  /** A turn from the room, before the worker runs it: notes which turn carried each command. */
  sawTurn(turn: Turn): void {
    if (!this.pending.length) return;
    for (const c of turn.cmds) {
      if (c.seat !== this.seat) continue;
      const p = this.pending.find((x) => x.seq === c.seq);
      if (p && !p.turn) p.turn = turn.t;
    }
  }

  /** A mirror update: settles commands whose turn has run, accepted or rejected. */
  observe(change: MirrorChange, m: Mirror): void {
    const t = m.lastTurn.value;
    for (const r of change.rejections) if (r.seat === this.seat) this.undoSeqs.delete(r.seq);
    if (!this.pending.length) return;
    const rejected = new Set(change.rejections.filter((r) => r.seat === this.seat).map((r) => r.seq));
    const keep: Pending[] = [];
    for (const p of this.pending) {
      if (rejected.has(p.seq)) continue;
      if (!p.turn || p.turn > t) {
        if (t - p.since < STALE_TURNS) keep.push(p);
        continue;
      }
      const entry = inverseOf(p, m, change, this.seat);
      if (entry && p.batch) {
        entry.batch = p.batch.id;
        entry.label = p.batch.label;
      }
      if (entry) this.push(entry);
    }
    this.pending = keep;
  }

  private push(entry: UndoEntry): void {
    // One earthworks gesture is many commands in a row: they undo together, last one first.
    const top = this.entries[this.entries.length - 1];
    // So is a gesture sent as a batch (a dressed street), whichever turns carried it.
    if (entry.batch !== undefined && top?.batch === entry.batch) {
      const was = top.intact;
      top.inverse = [...entry.inverse, ...top.inverse];
      top.intact = (mm) => was(mm) && entry.intact(mm);
      return;
    }
    if (
      entry.group &&
      top?.group &&
      entry.group.seq === top.group.seq + 1 &&
      entry.group.turn - top.group.turn <= 1
    ) {
      const heights = new Map([...top.group.heights, ...entry.group.heights]);
      top.inverse = [...entry.inverse, ...top.inverse];
      top.group = { seq: entry.group.seq, turn: entry.group.turn, heights };
      top.intact = (mm) =>
        [...heights].every(([i, h]) => mm.height(i % MAP_SIZE, Math.floor(i / MAP_SIZE)) === h);
      return;
    }
    this.entries.push(entry);
    if (this.entries.length > this.depth) this.entries.splice(0, this.entries.length - this.depth);
    this.size.value = this.entries.length;
  }

  /** Undoes the latest entry through `submit` (which must not record it again). */
  undo(m: Mirror, submit: (cmd: Command) => number): UndoOutcome {
    const entry = this.entries.pop();
    this.size.value = this.entries.length;
    if (!entry) return { ok: false, reason: 'EMPTY' };
    if (!entry.intact(m)) return { ok: false, reason: 'CHANGED' };
    const seqs = entry.inverse.map((cmd) => submit(cmd));
    for (const s of seqs) if (s >= 0) this.undoSeqs.add(s);
    return { ok: true, label: entry.label, seqs };
  }

  /** The entry the next undo would take, for a button that offers it. */
  peek(): UndoEntry | undefined {
    return this.entries[this.entries.length - 1];
  }

  /** Forget everything (a resync starts the world over). */
  clear(): void {
    this.entries.length = 0;
    this.pending = [];
    this.undoSeqs.clear();
    this.batch = null;
    this.batchLeft = 0;
    this.size.value = 0;
  }

  /** For tests: the labels on the stack, oldest first. */
  labels(): string[] {
    return this.entries.map((e) => e.label);
  }
}

export type { Before as UndoBefore };
