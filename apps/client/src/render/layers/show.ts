// P7J: the County Show on the town hall (docs/build/cycle-p7j-county-show.md). The year's rosettes hang
// in a row on the hall's front wall beside the door from the judging until the season ends, and a
// small plaque on the other side of the door records each show (a gold line a year). Static: built
// when the results or the season change, then left alone (the still frame holds).
import { plaqueGeometry, rosetteGeometry } from '@qoti/art';
import { content } from '@qoti/content';
import { entranceTiles, type BuildingView, type Rot4, type ShowResultView } from '@qoti/sim';
import { Mesh, type BufferGeometry } from 'three';
import { dayOf, seasonOf } from '../moments';
import { showSpots } from '../showPoses';
import { registerSoundSpots } from '../soundSpots';
import { groundY } from '../surface';
import type { LayerContext, RenderLayer } from './types';

/** How high the rosettes and the plaque hang (tiles over the door step), and how far off the wall. */
const HANG_Y = 0.95;
const OFF_WALL = 0.03;
/** The first rosette's distance from the door's middle along the wall, and the gap between them. */
const FIRST = 0.62;
const GAP = 0.17;

/** Where the hall's front wall is at its door: the door's middle on the wall line, the way out, and along the wall. */
export function hallFront(
  b: BuildingView,
): { x: number; z: number; ox: number; oz: number; ax: number; az: number } | null {
  const def = content.buildingById.get(b.def);
  if (!def) return null;
  const { entrance, front } = entranceTiles(def, b.x, b.z, b.rot as Rot4);
  const ox = front[0] - entrance[0];
  const oz = front[1] - entrance[1];
  return {
    x: entrance[0] + 0.5 + ox * 0.5,
    z: entrance[1] + 0.5 + oz * 0.5,
    ox,
    oz,
    // Along the wall, to the door's right as you face it from outside.
    ax: -oz,
    az: ox,
  };
}

/** The rosettes to hang now: the latest show's, from its judging to the end of its season. */
export function rosettesNow(results: readonly ShowResultView[], tick: number): number[] {
  const r = results[results.length - 1];
  if (!r || tick < r.tick) return [];
  const day = dayOf(tick);
  const judged = dayOf(r.tick);
  // Through the rest of the show's season (a season is six days).
  if (seasonOf(day) !== seasonOf(judged) || day - judged >= 6) return [];
  return r.classes
    .map((c) => c.rosette)
    .filter((k) => k > 0)
    .sort((a, b) => b - a);
}

export function showLayer(): RenderLayer {
  let ctx: LayerContext | null = null;
  const meshes: Mesh[] = [];
  const geoms = new Map<string, BufferGeometry>();
  let key = '';
  let unspots: (() => void) | null = null;

  const geom = (k: string, make: () => BufferGeometry): BufferGeometry => {
    let g = geoms.get(k);
    if (!g) {
      g = make();
      geoms.set(k, g);
    }
    return g;
  };

  function clear(): void {
    for (const mesh of meshes) ctx!.scene.remove(mesh);
    meshes.length = 0;
  }

  function place(g: BufferGeometry, x: number, y: number, z: number, ox: number, oz: number): void {
    const mesh = new Mesh(g, ctx!.material);
    mesh.position.set(x, y, z);
    // The pieces face +z; turn them to face out of the wall.
    mesh.rotation.y = Math.atan2(ox, oz);
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    mesh.castShadow = false;
    mesh.userData.noCast = true;
    ctx!.scene.add(mesh);
    meshes.push(mesh);
  }

  function rebuild(): void {
    const m = ctx!.mirror;
    const hall = [...m.buildings.values()]
      .filter((b) => b.def === 'town-hall' && b.stage === 'built')
      .sort((a, b) => a.id - b.id)[0];
    const results = m.show.value;
    const rosettes = rosettesNow(results, m.tick.value);
    const next = hall
      ? `${hall.id}:${hall.x},${hall.z},${hall.rot}|${results.length}|${rosettes.join(',')}`
      : '';
    if (next === key) return;
    key = next;
    clear();
    ctx!.invalidate();
    if (!hall || results.length === 0) return;
    const f = hallFront(hall);
    if (!f) return;
    const y = groundY(m, f.x + f.ox * 0.5, f.z + f.oz * 0.5) + HANG_Y;
    const wx = f.x + f.ox * OFF_WALL;
    const wz = f.z + f.oz * OFF_WALL;
    rosettes.forEach((k, i) => {
      const d = FIRST + i * GAP;
      place(
        geom(`r${k}`, () => rosetteGeometry(k)),
        wx + f.ax * d,
        y,
        wz + f.az * d,
        f.ox,
        f.oz,
      );
    });
    const years = Math.min(8, results.length);
    place(
      geom(`p${years}`, () => plaqueGeometry(years)),
      wx - f.ax * (FIRST + 0.1),
      y,
      wz - f.az * (FIRST + 0.1),
      f.ox,
      f.oz,
    );
  }

  return {
    id: 'show',
    motion: 'static',
    init(c) {
      ctx = c;
      unspots = registerSoundSpots('show', () => (ctx ? showSpots(ctx.mirror) : []));
      rebuild();
    },
    update() {
      rebuild();
    },
    dispose() {
      unspots?.();
      unspots = null;
      if (ctx) clear();
      for (const g of geoms.values()) g.dispose();
      geoms.clear();
      ctx = null;
    },
  };
}
