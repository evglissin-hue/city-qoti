// The season tools. Festival site (drag a box of 6 to 24 a side, or click a pattern site;
// it fills the planner's draft), guard points (up to three, filling the Watch's draft), walls
// (palisade and stone wall runs, the ghost refusing what the sim would, enclosures included) and
// ponds (Hearth: dig still water on open grass). The site and guard tools open from their books.
import { signal } from '@preact/signals';
import { content } from '@qoti/content';
import {
  canPaintWall,
  FESTIVAL_SITE_MAX,
  FESTIVAL_SITE_MIN,
  MAP_SIZE,
  MAX_WALL_TILES,
  MAX_ZONE_TILES,
  POND_COST,
  POND_FERTILITY,
  POND_FILL_COST,
  POND_MAX_HEIGHT,
  POND_MAX_TILES,
  Terrain,
  TERRAFORM_MAX_TILES,
  TILE_FP,
  WATCH_POSTURE_MAX,
  Water,
  type RoadPlacement,
} from '@qoti/sim';
import { rejectText } from '../../ui/messages';
import type { Mirror } from '../../state/mirror';
import { patternSiteRect } from '../../ui/seasons';
import { rankAtLeast } from '../../ui/village';
import { costBlock } from '../catalog';
import type { ToolContext } from '../context';
import { INPUT_COPY } from '../copy';
import { cursorHint } from '../hint';
import { proposeRoute } from '../route';
import type { Tool } from '../tool';

type Tile = [number, number];

function boxTiles(a: Tile, b: Tile): Tile[] {
  const [x0, x1] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])];
  const [z0, z1] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])];
  const out: Tile[] = [];
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) out.push([x, z]);
  return out;
}

/** Is a box a fair festival site? Open ground, 6 to 24 tiles a side (the sim's rule). */
export function festivalSiteOk(
  ctx: Pick<ToolContext, 'mirror'>,
  a: Tile,
  b: Tile,
): { ok: boolean; why?: string } {
  const w = Math.abs(a[0] - b[0]) + 1;
  const d = Math.abs(a[1] - b[1]) + 1;
  if (w < FESTIVAL_SITE_MIN || d < FESTIVAL_SITE_MIN)
    return {
      ok: false,
      why: `A festival wants at least ${FESTIVAL_SITE_MIN} by ${FESTIVAL_SITE_MIN} tiles (${w} by ${d}).`,
    };
  if (w > FESTIVAL_SITE_MAX || d > FESTIVAL_SITE_MAX)
    return { ok: false, why: `At most ${FESTIVAL_SITE_MAX} a side, or nobody finds the pies.` };
  // The sim's own rule (festival.plan, openGround): open ground means no building, water or
  // tree anywhere on it (C5F let a third of it be buildings, and the sim then refused the poster).
  for (const [x, z] of boxTiles(a, b)) {
    if (ctx.mirror.occupant(x, z) || ctx.mirror.water(x, z) || ctx.mirror.tree(x, z))
      return { ok: false, why: 'A festival wants open ground: no buildings, water or trees on it.' };
  }
  return { ok: true };
}

/**
 * The pattern site at (x, z), if any: one whose tiles include it, or, for sites that list no tiles
 * (Kitchen Garden, Children's Corner, Window Gardens, Reading Nook), one whose ground (its members
 * grown by the margin) covers it.
 */
export function patternSiteAt(
  ctx: Pick<ToolContext, 'mirror'>,
  x: number,
  z: number,
): { pattern: string; anchor: number } | null {
  const i = z * MAP_SIZE + x;
  for (const p of ctx.mirror.patterns.values()) {
    if (!p.discovered) continue;
    for (const s of p.sites) {
      const anchor = s.z * MAP_SIZE + s.x;
      if (s.tiles.length > 0) {
        if (s.tiles.includes(i)) return { pattern: p.id, anchor };
        continue;
      }
      const r = patternSiteRect(ctx.mirror, anchor, s.tiles, s.members);
      if (x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3]) return { pattern: p.id, anchor };
    }
  }
  return null;
}

export function festivalSiteTool(ctx: ToolContext): Tool {
  let start: Tile | null = null;
  let end: Tile | null = null;
  let cx = 0;
  let cy = 0;
  const done = (
    site: NonNullable<ReturnType<typeof patternSiteAt>> | { rect: [number, number, number, number] },
  ) => {
    const draft = ctx.ui.drafts?.().festival;
    if (draft) draft.value = { ...(draft.value ?? { menu: [], twist: '', music: 'none' }), site };
    ctx.ui.openPanel?.('festival');
  };
  const clear = () => {
    start = null;
    end = null;
    ctx.render.setGhost(null);
    cursorHint(null);
  };
  return {
    id: 'festival-site',
    lane: 'hearth',
    icon: 'festival',
    label: 'Festival site',
    hint: 'Drag a box for the festival, or click a Pattern Book site',
    order: 95,
    modes: ['standard'],
    hidden: () => true,
    pointerMove(p) {
      cx = p.clientX;
      cy = p.clientY;
      if (!p.tile) return;
      if (!start) {
        const site = patternSiteAt(ctx, p.tile.x, p.tile.z);
        ctx.render.setGhost({ kind: 'tiles', tiles: [[p.tile.x, p.tile.z]], valid: true });
        cursorHint(
          site
            ? `${content.patternById.get(site.pattern)?.name ?? 'A pattern site'}: click to hold it here`
            : 'Drag a box',
          cx,
          cy,
        );
        return;
      }
      end = [p.tile.x, p.tile.z];
      const ok = festivalSiteOk(ctx, start, end);
      ctx.render.setGhost({ kind: 'tiles', tiles: boxTiles(start, end), valid: ok.ok });
      cursorHint(ok.ok ? 'Here, then' : (ok.why ?? null), cx, cy);
    },
    pointerDown(p) {
      if (!p.tile) return;
      start = [p.tile.x, p.tile.z];
      end = start;
    },
    pointerUp(p) {
      if (!start) return;
      if (p.tile) end = [p.tile.x, p.tile.z];
      const a = start;
      const b = end ?? start;
      clear();
      if (a[0] === b[0] && a[1] === b[1]) {
        const site = patternSiteAt(ctx, a[0], a[1]);
        if (site) done(site);
        else ctx.ui.toast('No Pattern Book site there. Drag a box of open ground, or click inside a site.');
        return;
      }
      const ok = festivalSiteOk(ctx, a, b);
      if (!ok.ok) {
        ctx.ui.toast(ok.why ?? 'That will not do for a festival.');
        return;
      }
      done({
        rect: [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])],
      });
    },
    exit: clear,
  };
}

/** Guard points for the Watch: click to add (up to three), click one again to lift it. */
export function guardTool(ctx: ToolContext): Tool {
  const draft = () => ctx.ui.drafts?.().posture;
  const current = (): Tile[] =>
    draft()?.value ?? (ctx.mirror.watch.value?.posture ?? []).map(([x, z]) => [x, z]);
  return {
    id: 'guard',
    lane: 'ledger',
    icon: 'guard',
    label: 'Guard points',
    hint: `Click up to ${WATCH_POSTURE_MAX} spots the Watch should stand at`,
    order: 96,
    modes: ['standard'],
    hidden: () => true,
    pointerMove(p) {
      if (!p.tile) return;
      const tiles = current();
      const full = tiles.length >= WATCH_POSTURE_MAX;
      const on = tiles.some(([x, z]) => x === p.tile!.x && z === p.tile!.z);
      ctx.render.setGhost({ kind: 'tiles', tiles: [...tiles, [p.tile.x, p.tile.z]], valid: on || !full });
      cursorHint(
        on
          ? 'Click to lift this guard point'
          : full
            ? 'Three is plenty. Lift one first.'
            : 'A guard point here',
        p.clientX,
        p.clientY,
      );
    },
    pointerDown(p) {
      if (!p.tile) return;
      const d = draft();
      if (!d) return;
      const tiles = current();
      const at = tiles.findIndex(([x, z]) => x === p.tile!.x && z === p.tile!.z);
      if (at >= 0) d.value = tiles.filter((_, i) => i !== at);
      else if (tiles.length < WATCH_POSTURE_MAX) d.value = [...tiles, [p.tile.x, p.tile.z]];
      else ctx.ui.toast('Three guard points at most. Lift one first.');
      ctx.render.setGhost({ kind: 'tiles', tiles: d.value ?? [], valid: true });
      ctx.ui.openPanel?.('watch');
    },
    exit() {
      ctx.render.setGhost(null);
      cursorHint(null);
    },
  };
}

/**
 * The wall ghost: the sim's wall.paint checks in the same order (tiles, then whether the piece is
 * open to this valley, then rules/wall.ts on the Mirror), so it agrees with the command.
 */
export function wallGhost(ctx: Pick<ToolContext, 'mirror'>, def: string, tiles: Tile[]): RoadPlacement {
  const d = content.buildingById.get(def);
  if (!d?.defense?.blocks) return { ok: false, reason: 'INVALID' };
  if (!Array.isArray(tiles) || tiles.length === 0) return { ok: false, reason: 'INVALID' };
  if (tiles.length > MAX_ZONE_TILES) return { ok: false, reason: 'TOO_MANY' };
  for (const [x, z] of tiles) {
    if (x < 0 || z < 0 || x >= MAP_SIZE || z >= MAP_SIZE)
      return { ok: false, reason: 'OUT_OF_BOUNDS', firstBadTile: [x, z] };
  }
  const m = ctx.mirror;
  if (d.modes && !d.modes.includes(m.settings.value.mode)) return { ok: false, reason: 'LOCKED' };
  if (!rankAtLeast(m.town.value?.rank ?? m.charter.value?.rank, d.requires?.rank ?? 'village'))
    return { ok: false, reason: 'LOCKED' };
  // C5D's rule (rules/wall.ts), the one wall.paint runs: gates on roads, wall pieces skipped.
  const plan = canPaintWall(m, def, tiles, [...m.buildings.values()], m.meta.valleyGate);
  return plan.ok ? { ok: true } : { ok: false, reason: plan.reason, firstBadTile: plan.firstBadTile };
}

export const WALL_DEFS = ['palisade', 'stone-wall'] as const;

export function wallTool(ctx: ToolContext): Tool {
  const variant = signal<string>('palisade');
  let start: Tile | null = null;
  let tiles: Tile[] = [];
  let flip = false;
  const clear = () => {
    start = null;
    tiles = [];
    ctx.render.setGhost(null);
    cursorHint(null);
  };
  const preview = (x: number, y: number) => {
    const r = wallGhost(ctx, variant.value, tiles);
    ctx.render.setGhost({ kind: 'tiles', tiles, valid: r.ok });
    const name = content.buildingById.get(variant.value)?.name ?? 'Wall';
    cursorHint(
      r.ok ? `${name}: ${tiles.length} ${tiles.length === 1 ? 'piece' : 'pieces'}` : rejectText(r.reason),
      x,
      y,
    );
  };
  return {
    id: 'wall',
    lane: 'ledger',
    icon: 'wall',
    label: 'Walls',
    hint: 'Drag a run of wall. Walls never shut anyone in; leave room for a gate.',
    order: 32,
    modes: ['standard'],
    variants: WALL_DEFS.map((id) => ({ id, label: content.buildingById.get(id)?.name ?? id })),
    variant,
    // Until C5D opens the defense pieces (modes), there is nothing to paint.
    hidden: () => !WALL_DEFS.some((id) => content.buildingById.get(id)?.modes?.includes('standard') ?? true),
    pointerMove(p) {
      if (!p.tile) return;
      if (!start) {
        tiles = [[p.tile.x, p.tile.z]];
      } else tiles = proposeRoute(start, [p.tile.x, p.tile.z], flip).slice(0, MAX_WALL_TILES);
      preview(p.clientX, p.clientY);
    },
    pointerDown(p) {
      if (!p.tile) return;
      start = [p.tile.x, p.tile.z];
      tiles = [start];
      preview(p.clientX, p.clientY);
    },
    pointerUp(p) {
      if (!start) return;
      if (p.tile) tiles = proposeRoute(start, [p.tile.x, p.tile.z], flip).slice(0, MAX_WALL_TILES);
      const run = tiles;
      const r = wallGhost(ctx, variant.value, run);
      clear();
      if (!r.ok) {
        ctx.ui.toast(rejectText(r.reason));
        return;
      }
      ctx.submit({ t: 'wall.paint', def: variant.value, tiles: run });
    },
    key(e) {
      if (e.key === 'f' || e.key === 'F') {
        flip = !flip;
        return true;
      }
      if (e.key === 'Escape' && start) {
        clear();
        return true;
      }
      return false;
    },
    exit: clear,
  };
}

/** The pond's ground rules as the client reads them: the sim's order (commands/pond.ts pondBlocked). */
export interface PondCheck {
  ok: boolean;
  /** Plain line for the cursor, when not ok. */
  why?: string;
  /** Distinct tiles the dig would cover. */
  tiles: number;
  /** Coins the dig costs (3 a tile), whether or not it can go. */
  coins: number;
}

function distinctTiles(tiles: Tile[]): number[] {
  const seen = new Set<number>();
  const out: number[] = [];
  for (const [x, z] of tiles) {
    const i = z * MAP_SIZE + x;
    if (!seen.has(i)) {
      seen.add(i);
      out.push(i);
    }
  }
  return out;
}

/** Tiles in the pond these would make: themselves plus every pond tile joined to them. */
function pondSizeOf(m: Mirror, list: number[]): number {
  const set = new Set(list);
  const queue = [...list];
  for (let h = 0; h < queue.length; h++) {
    const i = queue[h]!;
    const x = i % MAP_SIZE;
    const z = (i - x) / MAP_SIZE;
    for (const [nx, nz] of [
      [x - 1, z],
      [x + 1, z],
      [x, z - 1],
      [x, z + 1],
    ] as Tile[]) {
      if (nx < 0 || nz < 0 || nx >= MAP_SIZE || nz >= MAP_SIZE) continue;
      const j = nz * MAP_SIZE + nx;
      if (set.has(j) || m.water(nx, nz) !== Water.pond) continue;
      set.add(j);
      queue.push(j);
    }
  }
  return set.size;
}

/** Can these tiles be dug as a pond, and for how much? The sim's rule on the Mirror, same order. */
export function pondOk(ctx: Pick<ToolContext, 'mirror'>, tiles: Tile[]): PondCheck {
  const m = ctx.mirror;
  const list = distinctTiles(tiles);
  const coins = list.length * POND_COST;
  const no = (why: string): PondCheck => ({ ok: false, why, tiles: list.length, coins });
  const W = INPUT_COPY.pondWhy;
  if (tiles.length > TERRAFORM_MAX_TILES) return no(rejectText('TOO_MANY'));
  if (m.weather.value?.frozen) return no(W.FROZEN!);
  for (const i of list) {
    const x = i % MAP_SIZE;
    const z = (i - x) / MAP_SIZE;
    if (m.water(x, z)) return no(W.WATER!);
    if (m.occupant(x, z) || m.road(x, z) || m.layers.fieldOwner[i]) return no(W.OCCUPIED!);
    if (!m.parcelUnlocked(x, z)) return no(W.LOCKED_PARCEL!);
    if (m.terrain(x, z) !== Terrain.grass && m.terrain(x, z) !== Terrain.meadow) return no(W.NOT_ALLOWED!);
    if (m.height(x, z) > POND_MAX_HEIGHT) return no(W.TOO_STEEP!);
    if (m.fertility(x, z) < POND_FERTILITY) return no(W.NEEDS_FERTILITY!);
    const near = m.decorNear(x * TILE_FP + TILE_FP / 2, z * TILE_FP + TILE_FP / 2, TILE_FP * 2);
    if (near.some((d) => Math.floor(d.fx / TILE_FP) === x && Math.floor(d.fz / TILE_FP) === z))
      return no(W.OCCUPIED!);
  }
  if (pondSizeOf(m, list) > POND_MAX_TILES) return no(W.TOO_MANY_POND!);
  if (m.pondShutsDoor(tiles)) return no(W.CUT_OFF!);
  const money = costBlock(m, { coins });
  if (money) return no(money === 'CANNOT_AFFORD' ? W.CANNOT_AFFORD! : rejectText(money));
  return { ok: true, tiles: list.length, coins };
}

/**
 * Can these pond tiles be filled in, and for how much? The sim's rule (commands/pond.ts fillBlocked).
 * `coins` is what the town pays (1 a tile). Erase uses it on pond tiles.
 */
export function fillOk(ctx: Pick<ToolContext, 'mirror'>, tiles: Tile[]): PondCheck {
  const m = ctx.mirror;
  const list = distinctTiles(tiles);
  const coins = list.length * POND_FILL_COST;
  const no = (why: string): PondCheck => ({ ok: false, why, tiles: list.length, coins });
  const W = INPUT_COPY.pondWhy;
  if (tiles.length > TERRAFORM_MAX_TILES) return no(rejectText('TOO_MANY'));
  if (m.weather.value?.frozen) return no(W.FROZEN!);
  for (const i of list) {
    const x = i % MAP_SIZE;
    const z = (i - x) / MAP_SIZE;
    if (m.water(x, z) !== Water.pond) return no(rejectText('NOT_ALLOWED'));
    if (m.occupant(x, z) || m.road(x, z) || m.layers.fieldOwner[i]) return no(W.OCCUPIED!);
    if (!m.parcelUnlocked(x, z)) return no(W.LOCKED_PARCEL!);
    const near = m.decorNear(x * TILE_FP + TILE_FP / 2, z * TILE_FP + TILE_FP / 2, TILE_FP * 2);
    if (near.some((d) => Math.floor(d.fx / TILE_FP) === x && Math.floor(d.fz / TILE_FP) === z))
      return no(W.OCCUPIED!);
  }
  const money = costBlock(m, { coins });
  if (money) return no(money === 'CANNOT_AFFORD' ? W.CANNOT_AFFORD! : rejectText(money));
  return { ok: true, tiles: list.length, coins };
}

export function pondTool(ctx: ToolContext): Tool {
  let start: Tile | null = null;
  let end: Tile | null = null;
  const clear = () => {
    start = null;
    end = null;
    ctx.render.setGhost(null);
    cursorHint(null);
  };
  return {
    id: 'pond',
    lane: 'hearth',
    icon: 'pond',
    label: 'Pond',
    hint: 'Drag to dig a pond on open grass. Frogs will hear of it.',
    order: 62,
    modes: ['standard'],
    pointerMove(p) {
      if (!p.tile) return;
      const tiles = start ? boxTiles(start, (end = [p.tile.x, p.tile.z])) : [[p.tile.x, p.tile.z] as Tile];
      const ok = pondOk(ctx, tiles);
      ctx.render.setGhost({ kind: 'tiles', tiles, valid: ok.ok });
      const standard = ctx.mirror.settings.value.mode === 'standard';
      cursorHint(
        ok.ok
          ? start
            ? INPUT_COPY.pondSummary(ok.tiles, standard ? ok.coins : null)
            : standard
              ? INPUT_COPY.pondStart(POND_COST)
              : null
          : (ok.why ?? null),
        p.clientX,
        p.clientY,
      );
    },
    pointerDown(p) {
      if (!p.tile) return;
      start = [p.tile.x, p.tile.z];
      end = start;
    },
    pointerUp(p) {
      if (!start) return;
      if (p.tile) end = [p.tile.x, p.tile.z];
      const tiles = boxTiles(start, end ?? start);
      clear();
      const ok = pondOk(ctx, tiles);
      if (!ok.ok) {
        // A plain click on one tile: the cursor hint already says why, so keep it up instead of a
        // toast saying it twice. A dragged box loses its hint on release, so that one still toasts.
        if (tiles.length === 1 && ok.why) cursorHint(ok.why, p.clientX, p.clientY);
        else ctx.ui.toast(ok.why ?? rejectText('INVALID'));
        return;
      }
      ctx.submit({ t: 'terrain.pond', tiles });
    },
    exit: clear,
  };
}
