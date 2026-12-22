import { effect, signal, type Signal } from '@preact/signals';
import { content } from '@qoti/content';
import { MAP_SIZE } from '@qoti/sim';
import { rankAtLeast } from '../../ui/village';
import type { Mirror } from '../../state/mirror';
import type { ToolContext } from '../context';
import { INPUT_COPY } from '../copy';
import { lowestFreeDistrictId } from '../districts';
import { cursorHint } from '../hint';
import type { Tool } from '../tool';

type Tile = [number, number];

/** What the brush paints: a district by id, a new district, or nothing (the eraser). */
export type DistrictBrush = number | 'new' | 'erase';

/** The most tiles one district command carries. */
const CHUNK = 256;

/** Every district's tiles from one pass over the layer. */
function tilesByDistrict(mirror: Mirror): Map<number, Tile[]> {
  const out = new Map<number, Tile[]>();
  const layer = mirror.layers.district;
  if (!layer) return out;
  for (let i = 0; i < layer.length; i++) {
    const id = layer[i]!;
    if (!id) continue;
    const list = out.get(id) ?? [];
    list.push([i % MAP_SIZE, Math.floor(i / MAP_SIZE)]);
    out.set(id, list);
  }
  return out;
}

/**
 * The district brush (Ledger): pick a district, a new one or the eraser on the shelf over the bar,
 * then drag a box. Only tiles that would change are sent, in commands of at most 256 tiles, and a
 * drag that takes several is one undo. Districts exist from Town rank; a sandbox valley draws freely.
 */
export function districtTool(ctx: ToolContext): Tool {
  // The brush lives in the UI state when there is one (the shelf reads it); tests run without.
  const own = signal<DistrictBrush>('new');
  const brush = (): Signal<DistrictBrush> => ctx.ui.districtBrush ?? own;
  let start: Tile | null = null;
  let end: Tile | null = null;
  let erase = false;
  let cx = 0;
  let cy = 0;
  /** A district this seat just drew and the Mirror has not heard of yet. */
  let pendingNew: number | null = null;
  let stop: (() => void)[] = [];
  let index: { rev: number; byId: Map<number, Tile[]> } | null = null;

  const districts = () => ctx.mirror.districts.value;
  const named = (id: number) => districts().find((d) => d.id === id);

  /** What a drag does now: the eraser, adding to a district, or drawing a new one. */
  function mode(): { verb: 'erase' } | { verb: 'add'; id: number } | { verb: 'new'; id: number } {
    const b = brush().peek();
    if (erase || b === 'erase') return { verb: 'erase' };
    if (typeof b === 'number' && named(b)) return { verb: 'add', id: b };
    return { verb: 'new', id: lowestFreeDistrictId(districts()) };
  }

  function tilesOf(id: number): Tile[] {
    const rev = ctx.mirror.layerRevision;
    if (!index || index.rev !== rev) index = { rev, byId: tilesByDistrict(ctx.mirror) };
    return index.byId.get(id) ?? [];
  }

  /** The box from the first tile to the last, only tiles the brush would change. */
  function changes(): Tile[] {
    if (!start || !end) return [];
    const layer = ctx.mirror.layers.district;
    const m = mode();
    const target = m.verb === 'erase' ? 0 : m.id;
    const [x0, x1] = [Math.min(start[0], end[0]), Math.max(start[0], end[0])];
    const [z0, z1] = [Math.min(start[1], end[1]), Math.max(start[1], end[1])];
    const out: Tile[] = [];
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        if (layer?.[z * MAP_SIZE + x] !== target) out.push([x, z]);
      }
    }
    return out;
  }

  function hoverHint(): string {
    const m = mode();
    if (m.verb === 'erase') return INPUT_COPY.districtErase;
    return m.verb === 'add' ? INPUT_COPY.districtAdd(named(m.id)!.name) : INPUT_COPY.districtNew;
  }

  function preview(): void {
    const tiles = changes();
    const m = mode();
    if (!start || !end) return;
    ctx.render.setGhost({ kind: 'tiles', tiles: tiles.length ? tiles : [end], valid: tiles.length > 0 });
    const name = m.verb === 'add' ? named(m.id)!.name : 'a new district';
    cursorHint(tiles.length ? INPUT_COPY.districtDragging(m.verb, tiles.length, name) : null, cx, cy);
  }

  function cancel(): void {
    start = null;
    end = null;
    ctx.render.setGhost(null);
    cursorHint(null);
  }

  function finish(): void {
    const m = mode();
    const tiles = changes();
    cancel();
    if (m.verb === 'new' && m.id === 0) {
      ctx.ui.toast(INPUT_COPY.districtFull(content.districts.max));
      return;
    }
    if (!tiles.length) {
      const name = m.verb === 'add' ? named(m.id)!.name : '';
      ctx.ui.toast(INPUT_COPY.districtSame(m.verb === 'erase' ? 'erase' : 'add', name));
      return;
    }
    const id = m.verb === 'erase' ? 0 : m.id;
    const parts: Tile[][] = [];
    for (let i = 0; i < tiles.length; i += CHUNK) parts.push(tiles.slice(i, i + CHUNK));
    if (parts.length > 1) {
      const label =
        m.verb === 'new'
          ? 'the new district'
          : m.verb === 'erase'
            ? 'taking tiles out of the district'
            : "the district's edge";
      ctx.ui.groupNext?.(parts.length, label);
    }
    for (const part of parts) ctx.submit({ t: 'district.paint', id, tiles: part });
    if (m.verb === 'new') {
      pendingNew = id;
      brush().value = id;
    }
  }

  /** Inks the selected district's edge, or nothing when no district is selected. */
  function ink(): void {
    const b = brush().value;
    void ctx.mirror.districts.value;
    const tiles = typeof b === 'number' && named(b) ? tilesOf(b) : [];
    ctx.render.highlight?.(tiles.length ? { tiles, outline: true, tone: 'ledger' } : null);
  }

  return {
    id: 'district',
    lane: 'ledger',
    icon: 'district',
    label: 'Districts',
    hint: INPUT_COPY.districtTool,
    order: 27,
    overlay: () => 'districts',
    hidden() {
      const m = ctx.mirror;
      return m.settings.value.mode === 'standard' && !rankAtLeast(m.town.value?.rank, 'town');
    },
    enter() {
      stop = [
        // A district that is gone (removed by either seat) is no longer the brush.
        effect(() => {
          const list = ctx.mirror.districts.value;
          const b = brush().peek();
          if (pendingNew !== null && list.some((d) => d.id === pendingNew)) pendingNew = null;
          if (typeof b === 'number' && b !== pendingNew && !list.some((d) => d.id === b))
            brush().value = 'new';
        }),
        effect(ink),
        // The tiles of a district move without its row changing (the layer's patches come first).
        ctx.mirror.onChange((c) => {
          if (c.full || c.rects.has('district')) ink();
        }),
      ];
    },
    exit() {
      for (const s of stop) s();
      stop = [];
      pendingNew = null;
      index = null;
      cancel();
      ctx.render.highlight?.(null);
    },
    pointerMove(p) {
      cx = p.clientX;
      cy = p.clientY;
      if (!p.tile) return;
      if (start) {
        end = [p.tile.x, p.tile.z];
        preview();
      } else {
        erase = p.shiftKey;
        ctx.render.setGhost({ kind: 'tiles', tiles: [[p.tile.x, p.tile.z]], valid: true });
        cursorHint(hoverHint(), cx, cy);
      }
    },
    pointerDown(p) {
      if (!p.tile) return;
      cx = p.clientX;
      cy = p.clientY;
      erase = p.shiftKey;
      start = [p.tile.x, p.tile.z];
      end = start;
      preview();
    },
    pointerUp(p) {
      if (!start) return;
      if (p.tile) end = [p.tile.x, p.tile.z];
      finish();
    },
    pointerLeave() {
      if (!start) {
        ctx.render.setGhost(null);
        cursorHint(null);
      }
    },
    key(e) {
      if (e.key === 'Escape' && start) {
        cancel();
        return true;
      }
      return false;
    },
  };
}
