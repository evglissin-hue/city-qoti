import { kitById, PLAQUE_FACES, ropePeg, type PlaqueFace } from '@qoti/art';
import { MAP_SIZE, type DuetDone, type DuetReady } from '@qoti/sim';
import {
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Vector3,
  type BufferGeometry,
  type CanvasTexture,
} from 'three';
import { frameLayout, toWorld } from '../duets/frameScene';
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
}

const MARKS: Readonly<Record<string, () => BufferGeometry>> = {
  frame: () => ropePeg(1),
};

/** Where the mark of a waiting act stands: beside what it is to be done to, out of the way of doing it. */
export function markSpot(m: LayerContext['mirror'], [act, , tile, subject]: DuetReady): MarkSpot {
  if (act === 'frame') {
    const l = frameLayout(m, subject);
    if (l) {
      const [x, z] = toWorld(l, l.bent.w / 2 + 0.55, l.haul[0][1] - 0.55);
      return { act, x, z, heading: l.heading + 0.35 };
    }
  }
  return { act, x: (tile % MAP_SIZE) + 0.5, z: Math.floor(tile / MAP_SIZE) + 0.5, heading: 0 };
}

const WOOD: Cut = {
  dark: 'rgba(58, 33, 16, 0.94)',
  light: 'rgba(255, 236, 196, 0.5)',
  sign: "Sansita, 'Alegreya Sans', sans-serif",
  print: 'Alegreya, Georgia, serif',
};

const place = new Matrix4();
const at = new Vector3();

export function duetMarksLayer(): RenderLayer {
  let ctx: LayerContext | null = null;
  let key = '';
  let marks: Mesh[] = [];
  const plates = new Map<
    number,
    { key: string; mesh: Mesh; map: CanvasTexture; material: MeshBasicMaterial }
  >();
  /** The web fonts arrive after the valley may have been drawn: the plates are lettered again when they do. */
  let fonts = 0;

  function dropPlate(id: number): void {
    const p = plates.get(id);
    if (!p) return;
    p.mesh.removeFromParent();
    p.mesh.geometry.dispose();
    p.map.dispose();
    p.material.dispose();
    plates.delete(id);
  }

  function syncMarks(c: LayerContext): boolean {
    const v = c.mirror.duets.value;
    const now = v?.now && v.now.count >= 0 ? v.now.act : null;
    const ready = (v?.ready ?? []).filter(([act]) => act !== now && MARKS[act]);
    const k = ready.map((r) => `${r.join('.')}@${c.mirror.revision.value}`).join(';');
    if (k === key) return false;
    key = k;
    for (const m of marks) {
      m.removeFromParent();
      m.geometry.dispose();
    }
    marks = ready.map((r) => {
      const s = markSpot(c.mirror, r);
      const mesh = new Mesh(MARKS[s.act]!(), c.material);
      mesh.position.set(s.x, groundY(c.mirror as unknown as SurfaceReader, s.x, s.z), s.z);
      mesh.rotation.y = s.heading;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      c.scene.add(mesh);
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
      const map = plateTexture(lines, face.w, face.h, WOOD);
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
      plates.set(id, { key: k, mesh, map, material });
      changed = true;
    }
    return changed;
  }

  function sync(): void {
    if (!ctx) return;
    const a = syncMarks(ctx);
    const b = syncPlates(ctx);
    if (a || b) ctx.invalidate();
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
      ctx = null;
    },
  };
}

/** A plate's middle in the world and the way it faces, for a camera that wants to read it. */
export function plateAt(
  m: LayerContext['mirror'],
  id: number,
  act: string,
): { at: [number, number, number]; out: [number, number] } | null {
  const d = m.decor.get(id);
  const face = PLAQUE_FACES[`plaque-${act}`];
  if (!d || !face) return null;
  decorMatrix(m, d.fx, d.fz, d.rot, place, d.def);
  at.set(...face.at).applyMatrix4(place);
  const out = new Vector3(0, 0, 1).transformDirection(place);
  return { at: [at.x, at.y, at.z], out: [out.x, out.z] };
}
