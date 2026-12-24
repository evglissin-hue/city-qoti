import {
  bowGeometry,
  kitById,
  PLAQUE_FACES,
  ropePeg,
  taperCrock,
  type PlaqueFace,
  type SaplingAge,
} from '@qoti/art';
import {
  alongOf,
  asideOf,
  lampRow,
  MAP_SIZE,
  type DecorView,
  type DuetDone,
  type DuetReady,
  type LampRow,
} from '@qoti/sim';
import {
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  type BufferGeometry,
  type CanvasTexture,
} from 'three';
import { bellsAtRest } from '../duets/bells/rest';
import { bellsGround } from '../duets/bells/scene';
import { postAtRest, postSpots } from '../duets/bridge/rest';
import { loopSize } from '../duets/bridge/scene';
import { frameLayout } from '../duets/frame/scene';
import { toWorld } from '../duets/ground';
import { holdLamps } from '../duets/lamps/hold';
import { crockAt } from '../duets/lamps/scene';
import { mindOak, oakOf, youngOak } from '../duets/oak/hold';
import { oakAtRest, oakWaits } from '../duets/oak/rest';
import { oakGround } from '../duets/oak/scene';
import { YoungOak } from '../duets/oak/young';
import { plateLines, plateTexture, type Cut } from '../duets/plate';
import { decorMatrix } from '../kitGeometry';
import { groundY, type SurfaceReader } from '../surface';
import type { LayerContext, RenderLayer } from './types';

/**
 * What a thing that takes two leaves lying about before (docs/spec/23-two-at-the-table.md, 8): a coil of rope
 * on either side of a peg, where its moment has come and nobody has taken hold. And the words on the plates
 * that stand there after, which the decor layer draws bare. A static layer: it does nothing between changes.
 */

/** Where a mark stands, in world tiles, and which way it faces. */
export interface MarkSpot {
  act: string;
  x: number;
  z: number;
  heading: number;
  /** How far over the ground its label goes, where it is taller than a peg. */
  high?: number;
}

const MARKS: Readonly<Record<string, () => BufferGeometry>> = {
  bells: bellsAtRest,
  bridge: postAtRest,
  frame: () => ropePeg(1),
  lamps: () => taperCrock(1),
  oak: oakAtRest,
};

/** The road of a waiting walk, with the lamps on it that have been left dark. */
function walkRow(m: LayerContext['mirror'], [, , tile, last]: DuetReady): LampRow<DecorView> | null {
  return lampRow(m.decor.values(), tile, last);
}

/** Every place an act's mark stands: a walk has two ends, and one of these at each. */
export function markSpots(m: LayerContext['mirror'], ready: DuetReady): MarkSpot[] {
  const [act, , tile] = ready;
  if (act === 'bridge') return postSpots(m, tile).map((s) => ({ act, high: 0.72, ...s }));
  const walk = act === 'lamps' ? walkRow(m, ready) : null;
  if (!walk) return [markSpot(m, ready)];
  return ([0, 1] as const).map((hand) => {
    const p = walk.lamps[hand === 0 ? 0 : walk.lamps.length - 1]!;
    const first = { along: alongOf(p, walk.axis), aside: asideOf(p, walk.axis, walk.row) };
    const [x, , z] = crockAt(walk, first, hand);
    return { act, x, z, heading: hand * 1.3 + 0.3 };
  });
}

/** Where the mark of a waiting act stands: beside what it is to be done to, out of the way of doing it. */
export function markSpot(m: LayerContext['mirror'], [act, , tile, subject]: DuetReady): MarkSpot {
  if (act === 'frame') {
    const l = frameLayout(m, subject);
    if (l) {
      const [x, z] = toWorld(l, l.bent.w / 2 + 0.55, l.haul[0][1] - 0.55);
      return { act, x, z, heading: l.heading + 0.35 };
    }
  }
  if (act === 'bridge') {
    const [first] = postSpots(m, tile);
    if (first) return { act, high: 0.72, ...first };
  }
  if (act === 'lamps') {
    const ends = markSpots(m, [act, 0, tile, subject]);
    if (ends.length > 1) return ends[0]!;
  }
  if (act === 'bells') {
    const g = bellsGround(m, tile, subject);
    return { act, x: g.x, z: g.z, heading: g.heading, high: 1.42 };
  }
  if (act === 'oak') {
    const g = oakGround(m, tile, subject);
    return { act, x: g.x, z: g.z, heading: g.heading, high: 1.28 };
  }
  return { act, x: (tile % MAP_SIZE) + 0.5, z: Math.floor(tile / MAP_SIZE) + 0.5, heading: 0 };
}

const FACES = {
  sign: "Sansita, 'Alegreya Sans', sans-serif",
  print: 'Alegreya, Georgia, serif',
} as const;

/** How the words are on each act's plate: cast in bronze, cut or burned in timber, painted in cream on enamel. */
const CUTS: Readonly<Record<string, Cut>> = {
  bridge: { dark: 'rgba(240, 240, 232, 0.95)', light: 'rgba(14, 18, 24, 0.6)', ...FACES },
  bells: { dark: 'rgba(61, 41, 12, 0.92)', light: 'rgba(255, 236, 176, 0.55)', ...FACES },
  frame: { dark: 'rgba(58, 33, 16, 0.94)', light: 'rgba(255, 236, 196, 0.5)', ...FACES },
  lamps: { dark: 'rgba(250, 238, 206, 0.97)', light: 'rgba(8, 26, 22, 0.55)', ...FACES },
  oak: { dark: 'rgba(52, 30, 14, 0.94)', light: 'rgba(255, 233, 190, 0.45)', ...FACES },
};

const place = new Matrix4();

export function duetMarksLayer(): RenderLayer {
  let ctx: LayerContext | null = null;
  let key = '';
  let marks: Mesh[] = [];
  /** The green's oak with its roots in a sack, while it waits to go in; and as it stands there after. */
  let waiting: YoungOak | null = null;
  let standing: YoungOak | null = null;
  let standingKey = '';
  const plates = new Map<
    number,
    { key: string; mesh: Mesh; map: CanvasTexture; material: MeshBasicMaterial; bow: Mesh | null }
  >();
  /** The web fonts arrive after the valley may have been drawn: the plates are lettered again when they do. */
  let fonts = 0;

  function dropPlate(id: number): void {
    const p = plates.get(id);
    if (!p) return;
    for (const mesh of [p.mesh, p.bow]) {
      mesh?.removeFromParent();
      mesh?.geometry.dispose();
    }
    p.map.dispose();
    p.material.dispose();
    plates.delete(id);
  }

  function syncMarks(c: LayerContext): boolean {
    const v = c.mirror.duets.value;
    const now = v?.now && v.now.count >= 0 ? v.now.act : null;
    const ready = (v?.ready ?? []).filter(([act]) => act !== now && MARKS[act]);
    const k = `${now ?? ''};${ready.map((r) => `${r.join('.')}@${c.mirror.revision.value}`).join(';')}`;
    if (k === key) return false;
    key = k;
    for (const m of marks) {
      m.removeFromParent();
      m.geometry.dispose();
    }
    waiting?.dispose();
    waiting = null;
    // The lamps of a walk that waits are left dark of an evening, until somebody has been along it.
    const walk = ready.find((r) => r[0] === 'lamps');
    if (now !== 'lamps' && v?.over?.act !== 'lamps')
      holdLamps((walk && walkRow(c.mirror, walk)?.lamps.map((p) => p.id)) ?? []);
    const spots = ready.flatMap((r) => markSpots(c.mirror, r));
    // The crocks stay where they are while the tapers out of them are carried off.
    if (now === 'lamps' && v?.now)
      spots.push(...markSpots(c.mirror, ['lamps', 0, v.now.tile, v.now.subject]));
    marks = spots.map((s) => {
      const mesh = new Mesh(MARKS[s.act]!(), c.material);
      mesh.position.set(s.x, groundY(c.mirror as unknown as SurfaceReader, s.x, s.z), s.z);
      mesh.rotation.y = s.heading;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      c.scene.add(mesh);
      if (s.act === 'oak') {
        mesh.updateMatrix();
        waiting = new YoungOak(c, 0, true).stand(oakWaits().premultiply(mesh.matrix));
      }
      return mesh;
    });
    return true;
  }

  function syncPlates(c: LayerContext): boolean {
    let changed = false;
    const done = new Map<number, DuetDone>();
    for (const d of c.mirror.duets.value?.done ?? []) if (d.plaque) done.set(d.plaque, d);
    for (const id of [...plates.keys()])
      if (!done.has(id) || !c.mirror.decor.has(id)) {
        dropPlate(id);
        changed = true;
      }
    for (const [id, row] of done) {
      const d = c.mirror.decor.get(id);
      const face: PlaqueFace | undefined = PLAQUE_FACES[`plaque-${row.act}`];
      if (!d || !face || !kitById.has(`plaque-${row.act}`)) continue;
      const lines = plateLines(row, c.mirror.seats.value);
      const k = `${lines.join('|')}|${d.fx},${d.fz},${d.rot}|${fonts}`;
      if (plates.get(id)?.key === k) continue;
      dropPlate(id);
      const map = plateTexture(lines, face.w, face.h, CUTS[row.act] ?? CUTS.frame!);
      const material = new MeshBasicMaterial({
        map,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const g = new PlaneGeometry(face.w, face.h);
      g.rotateX(-face.lean);
      g.translate(...face.at);
      decorMatrix(c.mirror, d.fx, d.fz, d.rot, place, d.def);
      g.applyMatrix4(place);
      const mesh = new Mesh(g, material);
      mesh.renderOrder = 1;
      mesh.userData.noCast = true;
      c.scene.add(mesh);
      plates.set(id, { key: k, mesh, map, material, bow: bowOver(c, row, face) });
      changed = true;
    }
    return changed;
  }

  /** The bow a bridge was opened with, over its plate, as even as they got it. `place` is the plate's. */
  function bowOver(c: LayerContext, row: DuetDone, face: PlaqueFace): Mesh | null {
    const [left, right] = row.kept ?? [];
    if (row.act !== 'bridge' || left === undefined || right === undefined) return null;
    // Its ends cut short, clear of what is written under it.
    const g = bowGeometry(loopSize(left), loopSize(right), 0.012, 0.56);
    g.translate(0, face.at[1] + face.h / 2 + 0.066, face.at[2] + 0.004);
    g.applyMatrix4(place);
    const bow = new Mesh(g, c.material);
    bow.castShadow = true;
    bow.receiveShadow = true;
    c.scene.add(bow);
    return bow;
  }

  /** The green's oak for its first seasons: as it was planted, and then a head taller. */
  function syncOak(c: LayerContext): boolean {
    mindOak(c.mirror);
    const oak = youngOak() >= 0 ? oakOf(c.mirror) : null;
    const k = oak ? `${oak.tile}:${oak.stage}:${c.mirror.revision.value}` : '';
    if (k === standingKey) return false;
    standingKey = k;
    standing?.dispose();
    standing = null;
    if (!oak) return true;
    const [x, z] = [oak.x + 0.5, oak.z + 0.5];
    place
      .makeRotationY(oakGround(c.mirror, oak.tile, oakHall(c)).heading)
      .setPosition(x, groundY(c.mirror as unknown as SurfaceReader, x, z), z);
    standing = new YoungOak(c, Math.min(2, oak.stage) as SaplingAge, true).stand(place);
    return true;
  }

  const oakHall = (c: LayerContext): number =>
    c.mirror.duets.value?.done.find((d) => d.act === 'oak')?.subject ?? 0;

  function sync(): void {
    if (!ctx) return;
    const changed = [syncMarks(ctx), syncPlates(ctx), syncOak(ctx)];
    if (changed.includes(true)) ctx.invalidate();
  }

  return {
    id: 'duetMarks',
    init(c) {
      ctx = c;
      sync();
      if (typeof document !== 'undefined' && document.fonts)
        void Promise.all([
          document.fonts.load('700 40px Sansita'),
          document.fonts.load('italic 500 40px Alegreya'),
        ]).then(() => {
          fonts++;
          sync();
        });
    },
    update() {
      sync();
    },
    dispose() {
      for (const id of [...plates.keys()]) dropPlate(id);
      for (const m of marks) {
        m.removeFromParent();
        m.geometry.dispose();
      }
      marks = [];
      waiting?.dispose();
      standing?.dispose();
      waiting = standing = null;
      ctx = null;
    },
  };
}
