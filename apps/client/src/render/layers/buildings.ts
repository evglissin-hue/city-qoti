import { drawDef } from '../defs';
import { footprintSize, type BuildingView } from '@qoti/sim';
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  SRGBColorSpace,
  Vector3,
} from 'three';
import type { Mirror } from '../../state/mirror';
import { KeyedBatch } from '../batch';
import { homeAges } from '../homes';
import {
  buildingKey,
  buildingKitOptions,
  buildingMatrix,
  buildingVariantGeometry,
  isSeasonal,
  setDrawSeason,
  setAgeReader,
  setRowReader,
  setWallReader,
  setWaterReader,
  setSoilReader,
  standLevel,
  type BuildingLevel,
} from '../kitGeometry';
import { artKitId, kitById, plantingOf, WALL_KITS, type Planting } from '@qoti/art';
import { levelFor, SwapQueue, type Level } from '../lod';
import { footingOf, groundPlan, type Footing } from '../groundPlan';
import { blankWalls, type BlankWall } from '../blankWalls';
import { WallSigns, wallsLent } from '../wallSigns';
import { plantingBoard } from '../plantingBoard';
import { gardenParams, lotsFor, lotSignature, rowParams, type GardenSides, type ScreenLot } from '../lots';
import { levelY } from '../coords';
import type { KitAnchors } from '@qoti/art';
import { boardPaint, onSignFace, paintBoard } from '../signBoard';
import type { LayerContext, RenderLayer } from './types';
import { hidesForProject } from './projects';

/** Beyond this many tiles from the camera, buildings swap to their low detail version (the preset's). */
const LOD_DISTANCE = 75;

/**
 * Within this many tiles of the eye a building is drawn for somebody standing at its door (`close`): only the
 * evening walk, the first person of "things that take two" and the closest zoom come so near, and there are never
 * more than a dozen. Not on Low.
 */
export const CLOSE_DISTANCE = 8;
/** The most buildings drawn close at once. */
export const CLOSE_MOST = 12;

/** A building's level at `distance` from the eye: close, then as every kit (`levelFor`). */
export function buildingLevelFor(
  prev: BuildingLevel | undefined,
  distance: number,
  detail: number,
  close: number,
): BuildingLevel {
  if (close > 0 && distance < close + (prev === 'close' ? 0.8 : 0)) return 'close';
  return levelFor(prev === 'close' ? 'high' : prev, distance, detail);
}

/**
 * What building keys cost to build (the chunk rebuild budget is 4 ms a key): every rebuild
 * that builds keys adds to these, and logs its own total in a dev or ?debug session.
 */
export const buildingBuildStats = { keys: 0, ms: 0, worst: 0, worstKey: '' };
let runKeys = 0;
let runMs = 0;
const logBuilds =
  typeof location !== 'undefined' && (import.meta.env?.DEV === true || location.search.includes('debug'));

function timedBuild(key: string, make: () => BufferGeometry): BufferGeometry {
  const t0 = performance.now();
  const g = make();
  const ms = performance.now() - t0;
  const st = buildingBuildStats;
  st.keys++;
  st.ms += ms;
  runKeys++;
  runMs += ms;
  if (ms > st.worst) {
    st.worst = ms;
    st.worstKey = key;
  }
  return g;
}

/** E4's back garden kit (`packages/art/src/kits/gardens.ts`), drawn on every garden lot. */
const GARDEN_KIT = 'back-garden';

/** A garden's build key: its size, variant and level of detail, and every param. */
function gardenKey(g: ScreenLot, params: Record<string, string | number | boolean>, lod: Level): string {
  const keys = Object.keys(params).sort();
  return `g:${GARDEN_KIT}:${g.w}x${g.d}:${(g.id % 8) + 1}:${lod}:${keys.map((k) => `${k}=${String(params[k])}`).join(';')}`;
}

const probe = new Vector3();
const local = new Matrix4();

// `rowNeighbors` (the V1B probe, the V3.0 fallback) lives in lots.ts with `rowParams`; kept exported here.
export { rowNeighbors } from '../lots';

/**
 * The kit-local sides of a wall piece (palisade, stone wall, gate) that a built wall piece
 * stands beside, so runs join up and corners turn. A gate joins along its own run only (its x
 * sides), so a wall meeting it head-on does not poke through its leaves.
 */
export function wallNeighbors(mirror: Mirror, b: BuildingView): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  const def = drawDef(b.def);
  if (!def || b.stage !== 'built') return out;
  const gate = artKitId(def.art) === 'gate';
  buildingMatrix(b.def, b.x, b.z, b.rot, 0, local);
  for (const [key, u, w] of [
    ['wx-', -0.5, 0.5],
    ['wx+', 1.5, 0.5],
    ['wz-', 0.5, -0.5],
    ['wz+', 0.5, 1.5],
  ] as const) {
    if (gate && key[1] === 'z') continue;
    probe.set(u, 0, w).applyMatrix4(local);
    const id = mirror.occupant(Math.floor(probe.x), Math.floor(probe.z));
    const nb = id && id !== b.id ? mirror.buildings.get(id) : undefined;
    const ndef = nb ? drawDef(nb.def) : undefined;
    if (!nb || !ndef || nb.stage !== 'built' || !WALL_KITS.has(artKitId(ndef.art))) continue;
    // A gate only takes a wall at its run's ends (its run is along world x at rotations 0 and 2).
    if (artKitId(ndef.art) === 'gate' && (nb.rot % 2 === 0 ? nb.z !== b.z : nb.x !== b.x)) continue;
    out[key] = true;
  }
  return out;
}

// --- The painted signs of businesses ------------------------------------------------------

/** What a business's sign says after the keeper's family name, by trade. */
const SIGN_WORDS: Readonly<Record<string, string>> = {
  baker: 'Bakery',
  carpenter: 'Joinery',
  chandler: 'Candles',
  'cider-maker': 'Cider',
  dairy: 'Dairy',
  'grain-farm': 'Farm',
  hives: 'Honey',
  'market-garden': 'Gardens',
  orchard: 'Orchard',
  'sheep-run': 'Fold',
  shop: 'Stores',
  weaver: 'Looms',
};

/**
 * The words on a business's painted sign (docs/spec/13-ledger.md, "Levels are drawn"): from
 * level 2, the keeper's family name and the trade ("Fenwick's Bakery"). Null for a level 1
 * business, one with no keeper yet, or one whose players painted their own words (the signs layer
 * letters those on the same board).
 */
export function businessSignText(b: BuildingView, family: string | undefined): string | null {
  if (!b.trade || (b.level ?? 1) < 2 || !family || b.stage !== 'built') return null;
  if (typeof b.custom?.sign === 'string' && b.custom.sign.trim()) return null;
  const word = SIGN_WORDS[b.trade];
  return word ? `${family}'s ${word}` : `${family}'s`;
}

const CELL_W = 512;
const CELL_H = 128;
const ATLAS_COLS = 4;

interface SignCell {
  /** The building it is over, whose board is always painted alike. */
  id: number;
  /** What shapes the board (the building's key and where it stands) and the words on it. */
  key: string;
  text: string;
  slot: number;
  /** The board's corners in world space, lower left first, counterclockwise from the front. */
  corners: [Vector3, Vector3, Vector3, Vector3];
  /** The lettered part of the cell, as a fraction of its width and height. */
  fw: number;
  fh: number;
}

/**
 * Every business's name in one canvas atlas (cells of 512 x 128) on one mesh of quads, so a town of
 * signed businesses costs one draw. A cell is lettered once when its words change.
 */
class SignAtlas {
  readonly mesh: Mesh;
  private readonly material: MeshStandardMaterial;
  private canvas: HTMLCanvasElement | null = null;
  private texture: CanvasTexture | null = null;
  private rows = 8;
  private readonly cells = new Map<number, SignCell>();
  private free: number[] = [];
  private next = 0;
  private dirty = false;

  constructor() {
    this.material = new MeshStandardMaterial({
      roughness: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.mesh = new Mesh(new BufferGeometry(), this.material);
    this.mesh.userData.noCast = true;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    onSignFace(() => {
      for (const c of this.cells.values()) this.letter(c);
      this.relettered?.();
    });
  }

  /** Told when the boards were lettered again (the face they are lettered in came late). */
  relettered: (() => void) | null = null;

  has(id: number): SignCell | undefined {
    return this.cells.get(id);
  }

  ids(): IterableIterator<number> {
    return this.cells.keys();
  }

  set(id: number, cell: Omit<SignCell, 'id' | 'slot' | 'fw' | 'fh'>, aspect: number): void {
    const old = this.cells.get(id);
    const slot = old?.slot ?? this.free.pop() ?? this.next++;
    if (slot >= ATLAS_COLS * this.rows) this.grow();
    const fw = Math.min(1, (CELL_H * aspect) / CELL_W);
    const fh = Math.min(1, CELL_W / aspect / CELL_H);
    const full = { ...cell, id, slot, fw, fh };
    this.cells.set(id, full);
    if (!old || old.text !== cell.text || old.fw !== fw) this.letter(full);
    this.dirty = true;
  }

  drop(id: number): boolean {
    const c = this.cells.get(id);
    if (!c) return false;
    this.cells.delete(id);
    this.free.push(c.slot);
    this.dirty = true;
    return true;
  }

  private ensureCanvas(): CanvasRenderingContext2D | null {
    if (typeof document === 'undefined') return null;
    if (!this.canvas) {
      this.canvas = document.createElement('canvas');
      this.canvas.width = CELL_W * ATLAS_COLS;
      this.canvas.height = CELL_H * this.rows;
      this.texture = new CanvasTexture(this.canvas);
      this.texture.colorSpace = SRGBColorSpace;
      this.texture.anisotropy = 4;
      this.material.map = this.texture;
      this.material.needsUpdate = true;
    }
    return this.canvas.getContext('2d');
  }

  /** Doubles the atlas (up to 64 rows) and letters every cell again. */
  private grow(): void {
    this.rows = Math.min(64, this.rows * 2);
    if (this.canvas) {
      this.canvas.height = CELL_H * this.rows;
      this.texture?.dispose();
      this.texture = new CanvasTexture(this.canvas);
      this.texture.colorSpace = SRGBColorSpace;
      this.texture.anisotropy = 4;
      this.material.map = this.texture;
      this.material.needsUpdate = true;
    }
    for (const c of this.cells.values()) this.letter(c);
  }

  /** The board and its words, by the sign painter's hand (render/signBoard.ts). */
  private letter(c: SignCell): void {
    const g = this.ensureCanvas();
    if (!g) return;
    const x0 = (c.slot % ATLAS_COLS) * CELL_W;
    const y0 = Math.floor(c.slot / ATLAS_COLS) * CELL_H;
    const w = CELL_W * c.fw;
    const h = CELL_H * c.fh;
    const x = x0 + (CELL_W - w) / 2;
    const y = y0 + (CELL_H - h) / 2;
    // (The cell's own ground runs past the board, so nothing of a neighbor's bleeds in from afar.)
    const paint = boardPaint(c.id);
    g.fillStyle = `#${paint.ground.toString(16).padStart(6, '0')}`;
    g.fillRect(x0, y0, CELL_W, CELL_H);
    paintBoard(g, x, y, w, h, c.text, paint);
    if (this.texture) this.texture.needsUpdate = true;
  }

  /** Rebuilds the quads after cells came, went or moved; true when it did. */
  flush(): boolean {
    if (!this.dirty) return false;
    this.dirty = false;
    const n = this.cells.size;
    const pos = new Float32Array(n * 12);
    const uv = new Float32Array(n * 8);
    const nor = new Float32Array(n * 12);
    const idx: number[] = [];
    const e1 = new Vector3();
    const e2 = new Vector3();
    let i = 0;
    for (const c of this.cells.values()) {
      const u0 = ((c.slot % ATLAS_COLS) + (1 - c.fw) / 2) / ATLAS_COLS;
      const u1 = u0 + c.fw / ATLAS_COLS;
      // Canvas rows run down, texture v runs up.
      const row = Math.floor(c.slot / ATLAS_COLS);
      const v1 = 1 - (row + (1 - c.fh) / 2) / this.rows;
      const v0 = v1 - c.fh / this.rows;
      const uvs = [u0, v0, u1, v0, u1, v1, u0, v1];
      e1.subVectors(c.corners[1], c.corners[0]);
      e2.subVectors(c.corners[3], c.corners[0]);
      const nn = e1.clone().cross(e2).normalize();
      for (let k = 0; k < 4; k++) {
        c.corners[k]!.toArray(pos, (i * 4 + k) * 3);
        nn.toArray(nor, (i * 4 + k) * 3);
        uv[(i * 4 + k) * 2] = uvs[k * 2]!;
        uv[(i * 4 + k) * 2 + 1] = uvs[k * 2 + 1]!;
      }
      idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
      i++;
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('normal', new BufferAttribute(nor, 3));
    g.setAttribute('uv', new BufferAttribute(uv, 2));
    g.setIndex(idx);
    this.mesh.geometry.dispose();
    this.mesh.geometry = g;
    this.mesh.visible = n > 0;
    return true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.texture?.dispose();
    this.material.dispose();
  }
}

const signPlace = new Matrix4();
const signLook = new Matrix4();
const signUp = new Vector3(0, 1, 0);
const signOrigin = new Vector3();

/** The world corners of a kit's sign board for a building standing at `level`. */
function boardCorners(
  b: BuildingView,
  level: number,
  sign: { center: [number, number, number]; normal: [number, number, number]; width: number; height: number },
): [Vector3, Vector3, Vector3, Vector3] {
  buildingMatrix(b.def, b.x, b.z, b.rot, level, signPlace);
  const center = new Vector3(...sign.center).applyMatrix4(signPlace);
  const normal = new Vector3(...sign.normal).transformDirection(signPlace);
  center.addScaledVector(normal, 0.004);
  // The board's right and up, seen from the front.
  signLook.lookAt(signOrigin, normal.clone().negate(), signUp);
  const right = new Vector3().setFromMatrixColumn(signLook, 0).multiplyScalar(sign.width / 2);
  const up = new Vector3().setFromMatrixColumn(signLook, 1).multiplyScalar(sign.height / 2);
  return [
    center.clone().sub(right).sub(up),
    center.clone().add(right).sub(up),
    center.clone().add(right).add(up),
    center.clone().sub(right).add(up),
  ];
}

/** R1D's unlock from Odette Fenwick's finale: every Market Square stands roofed as the Market Hall. */
export const MARKET_HALL_UNLOCK = 'market-hall';

/**
 * The view a building is drawn from. Once the Market Hall is unlocked a Market Square carries
 * `hall` among its params (through `custom`, which `buildingParams` copies in), so its key and its
 * geometry change with the unlock and nothing else needs to know.
 */
export function drawnView(b: BuildingView, hall: boolean): BuildingView {
  if (!hall || b.def !== 'market-square') return b;
  return { ...b, custom: { ...b.custom, hall: true } };
}

/**
 * Buildings: every building as it stands (its seeded variant, the player's customization,
 * stock piles and crops from its runtime, or its construction stage) in one BatchedMesh, so the
 * whole hamlet is a single draw call. Distant buildings swap to a cheaper version. Each stands on
 * its pad, the flat terrace the ground is drawn to under its footprint (see `padLevel`), so no
 * foundation hangs over a slope.
 */
/** The buildings layer, which also tells the camera how tall a building stands. */
export interface BuildingsLayer extends RenderLayer {
  /** The world height of the top of building `id` as drawn, or null when it is not drawn. */
  topOf(id: number): number | null;
}

export function buildingsLayer(): BuildingsLayer {
  let batch: KeyedBatch | null = null;
  let ctx: LayerContext | null = null;
  const lods = new Map<number, BuildingLevel>();
  // Swaps wait in a queue, nearest first, a few a frame (lod.ts).
  const swaps = new SwapQueue<BuildingLevel>();
  const centers = new Map<number, Vector3>();
  const camPos = new Vector3();
  const lastCam = new Vector3(Infinity, 0, 0);
  const m = new Matrix4();
  let lodTimer = 0;
  // The names on businesses' painted signs, and each signed building's board by its key.
  const signs = new SignAtlas();
  const boards = new Map<number, { key: string; sign: NonNullable<KitAnchors['sign']> | null }>();

  /** Puts each business's name on its board; true when a sign came, went or changed. */
  function updateSigns(): boolean {
    if (!ctx) return false;
    const seen = new Set<number>();
    for (const b of ctx.mirror.buildings.values()) {
      const family = b.keeperId ? ctx.mirror.residents.get(b.keeperId)?.family : undefined;
      const text = businessSignText(b, family);
      if (!text) continue;
      const level = standLevel(ctx.mirror, b.def, b.x, b.z, b.rot);
      const key = `${buildingKey(b)}|${b.x},${b.z},${b.rot},${level}`;
      let board = boards.get(b.id);
      if (!board || board.key !== key) {
        const def = drawDef(b.def);
        const kit = def ? kitById.get(artKitId(def.art)) : undefined;
        board = { key, sign: kit?.anchors?.(buildingKitOptions(b)).sign ?? null };
        boards.set(b.id, board);
      }
      if (!board.sign) continue;
      seen.add(b.id);
      const cell = signs.has(b.id);
      if (cell && cell.key === key && cell.text === text) continue;
      signs.set(
        b.id,
        { key, text, corners: boardCorners(b, level, board.sign) },
        board.sign.width / board.sign.height,
      );
    }
    for (const id of [...signs.ids()]) if (!seen.has(id)) signs.drop(id);
    for (const id of [...boards.keys()]) if (!ctx.mirror.buildings.has(id)) boards.delete(id);
    return signs.flush();
  }

  // The lots, once per rebuild: each building's row params, and the garden lots drawn in the same
  // batch under negative ids (lot ids and building ids share the sim's counter, so they never meet, and
  // the negative id keeps even a synthetic lot out of a building's way).
  let rows = new Map<number, Record<string, string | number | boolean>>();
  let ages = new Map<number, number>();
  let gardenSides = new Map<number, GardenSides>();
  const gardens = new Map<number, ScreenLot>();
  let lotSig = '';

  // What grows on each key's lot (its trees, hedges and flowers are other layers' to draw): remembered as the
  // key is built, posted on the planting board as an item takes it. The two levels of a lot grow the same.
  const growing = new Map<string, Planting>();
  const lotKey = (key: string): string => key.replace(/:(high|low)(?=:|$)/, '');
  // And where each key's walls, posts and casks stand, for the ground plan: the near level's as soon as there
  // is one, for the far one leaves its small things out.
  const footings = new Map<string, { footing: Footing; whole: boolean }>();
  const plotKey = (key: string): string => key.replace(/:(high|low|close)(:no\d+)?(?=:|$)/, '');
  const isFar = (key: string): boolean => /:low(?=:|$)/.test(key);
  function grownIn(key: string, g: BufferGeometry): BufferGeometry {
    const lot = lotKey(key);
    if (!growing.has(lot)) growing.set(lot, plantingOf(g));
    const plot = plotKey(key);
    if (!footings.get(plot)?.whole) footings.set(plot, { footing: footingOf(g), whole: !isFar(key) });
    return g;
  }

  // The sign painter's work on blank walls (wallSigns.ts): what each plot has to lend, found once, on the near
  // level's model.
  let painted: WallSigns | null = null;
  const blanks = new Map<string, BlankWall[]>();
  const step = new Vector3();
  /** How far one can step back from a wall before another building is at one's back (tiles, 6 at most). */
  const roomBefore = (id: number, at: Vector3, out: Vector3): number => {
    for (let far = 0.5; far < 6; far += 0.5) {
      step.copy(at).addScaledVector(out, far);
      const there = ctx?.mirror.occupant(Math.floor(step.x), Math.floor(step.z)) ?? 0;
      if (there !== id && ctx?.mirror.buildings.has(there)) return far - 0.5;
    }
    return 6;
  };
  function lendWalls(b: BuildingView, key: string): void {
    if (!painted) return;
    const most = wallsLent(b);
    const plot = plotKey(key);
    let walls = blanks.get(plot) ?? null;
    if (!walls && most > 0 && !isFar(key)) {
      const g = buildingVariantGeometry(b, 'high');
      blanks.set(plot, (walls = blankWalls(g)));
      g.dispose();
    }
    painted.set(b.id, walls, most, m);
  }
  function plant(id: number, key: string): void {
    const planting = growing.get(lotKey(key));
    if (ctx && planting) plantingBoard(ctx.mirror).set(`lot:${id}`, planting, m);
    const stood = footings.get(plotKey(key));
    if (ctx && stood) groundPlan(ctx.mirror).set(`lot:${id}`, stood.footing, m);
  }

  /** Draws one garden lot (`back-garden`, E4's kit; nothing while it is missing). */
  function placeGarden(g: ScreenLot): boolean {
    const kit = kitById.get(GARDEN_KIT);
    const sides = gardenSides.get(g.id);
    if (!ctx || !batch || !kit || !sides) return false;
    const id = -g.id;
    const level = ctx.mirror.padLevel(Math.floor(g.x + g.w / 2), Math.floor(g.z + g.d / 2));
    m.makeTranslation(g.x, levelY(level), g.z);
    if (!lods.has(id)) {
      const c = centers.get(id);
      camPos.setFromMatrixPosition(ctx.camera.matrixWorld);
      lods.set(
        id,
        c ? levelFor(undefined, c.distanceTo(camPos), ctx.env?.buildingDetail ?? LOD_DISTANCE) : 'high',
      );
    }
    const params = { ...sides, season: ctx.mirror.clock.value.season };
    const lod: Level = lods.get(id) === 'low' ? 'low' : 'high';
    const key = gardenKey(g, params, lod);
    const seed = (g.id % 8) + 1;
    const changed = batch.set(
      id,
      key,
      () =>
        grownIn(
          key,
          timedBuild(key, () => kit.build({ size: [g.w, g.d], seed, lod, params })),
        ),
      m,
    );
    plant(id, key);
    return changed;
  }

  // Whether Odette's finale has roofed the square (the Mirror's town view, R1D's unlock).
  let hall = false;
  const hallNow = (): boolean => !!ctx?.mirror.town.value?.unlocked?.includes(MARKET_HALL_UNLOCK);

  function place(b0: BuildingView): boolean {
    if (!ctx || !batch) return false;
    const b = drawnView(b0, hall);
    buildingMatrix(b.def, b.x, b.z, b.rot, standLevel(ctx.mirror, b.def, b.x, b.z, b.rot), m);
    let lod = lods.get(b.id);
    if (!lod) {
      // A new building starts at the level its distance asks for, so far ones never build
      // their full detail just to swap it away.
      const c = centers.get(b.id);
      camPos.setFromMatrixPosition(ctx.camera.matrixWorld);
      lod = c ? levelFor(undefined, c.distanceTo(camPos), ctx.env?.buildingDetail ?? LOD_DISTANCE) : 'high';
      lods.set(b.id, lod);
    }
    const key = buildingKey(b, lod);
    const changed = batch.set(
      b.id,
      key,
      () => {
        const g = grownIn(
          key,
          timedBuild(key, () => buildingVariantGeometry(b, lod)),
        );
        if (!isFar(key) && !blanks.has(plotKey(key)) && wallsLent(b) > 0)
          blanks.set(plotKey(key), blankWalls(g));
        return g;
      },
      m,
    );
    plant(b.id, key);
    lendWalls(b, key);
    return changed;
  }

  function rebuild(): void {
    if (!ctx || !batch) return;
    runKeys = 0;
    runMs = 0;
    const seen = new Set<number>();
    // Every row param and garden comes from lotsFor, once per rebuild.
    const screen = lotsFor(ctx.mirror);
    rows = rowParams(ctx.mirror, screen);
    // How weathered each home is, from the shared Mirror (render/homes.ts).
    ages = homeAges(ctx.mirror.buildings.values(), (def) => drawDef(def)?.category === 'home');
    gardenSides = gardenParams(ctx.mirror, screen);
    lotSig = lotSignature(ctx.mirror);
    // The sim reports building changes that leave the picture as it was (a resident moving
    // in, a counter ticking over); only a real change drops the still-frame cache.
    let changed = false;
    for (const b of ctx.mirror.buildings.values()) {
      if (hidesForProject(ctx.mirror, b)) continue;
      seen.add(b.id);
      const def = drawDef(b.def);
      const [w, d] = def ? footprintSize(def, b.rot) : [1, 1];
      centers.set(b.id, new Vector3(b.x + w / 2, 0, b.z + d / 2));
      if (place(b)) changed = true;
    }
    gardens.clear();
    for (const g of screen.gardens) {
      const id = -g.id;
      seen.add(id);
      gardens.set(id, g);
      centers.set(id, new Vector3(g.x + g.w / 2, 0, g.z + g.d / 2));
      if (placeGarden(g)) changed = true;
    }
    for (const id of batch.ids()) {
      if (seen.has(id)) continue;
      changed = true;
      batch.remove(id);
      plantingBoard(ctx.mirror).delete(`lot:${id}`);
      groundPlan(ctx.mirror).delete(`lot:${id}`);
      painted?.delete(id);
      lods.delete(id);
      swaps.delete(id);
      centers.delete(id);
    }
    lastCam.set(Infinity, 0, 0);
    if (updateSigns()) changed = true;
    painted?.town(ctx.mirror.buildings.values());
    if (painted?.flush(roomBefore)) changed = true;
    if (changed) ctx.invalidate();
    if (logBuilds && runKeys > 0) {
      const st = buildingBuildStats;
      console.info(
        `[buildings] built ${runKeys} keys in ${runMs.toFixed(1)} ms (worst so far ${st.worst.toFixed(2)} ms: ${st.worstKey})`,
      );
    }
  }

  /**
   * Swaps buildings between full and low detail by distance (with hysteresis, and a few swaps a
   * frame, nearest first; lod.ts), re-judging a couple of times a second or when the camera moves.
   */
  function updateLods(dt: number): boolean {
    if (!ctx) return false;
    lodTimer -= dt;
    camPos.setFromMatrixPosition(ctx.camera.matrixWorld);
    // The first look (after a load or a big change) swaps everything at once.
    const first = !Number.isFinite(lastCam.x);
    if (lodTimer <= 0 || camPos.distanceToSquared(lastCam) >= 4) {
      lodTimer = 0.4;
      lastCam.copy(camPos);
      const detail = ctx.env?.buildingDetail ?? LOD_DISTANCE;
      const close = (ctx.env?.nearDetail ?? 1) > 0 ? CLOSE_DISTANCE : 0;
      let near = 0;
      const judge = (id: number): void => {
        const c = centers.get(id);
        if (!c) return;
        const d = c.distanceTo(camPos);
        const now = lods.get(id) ?? 'high';
        const want = buildingLevelFor(now, d, detail, id > 0 && near < CLOSE_MOST ? close : 0);
        if (want === 'close') near++;
        if (want === now) swaps.delete(id);
        else swaps.set(id, want, d);
      };
      for (const b of ctx.mirror.buildings.values()) judge(b.id);
      for (const id of gardens.keys()) judge(id);
    }
    const buildings = ctx.mirror.buildings;
    return (
      swaps.drain((id, level) => {
        if (id < 0) {
          const g = gardens.get(id);
          if (!g) return;
          lods.set(id, level);
          placeGarden(g);
          return;
        }
        const b = buildings.get(id);
        if (!b) return;
        lods.set(id, level);
        place(b);
      }, first) > 0
    );
  }

  return {
    id: 'buildings',
    topOf: (id) => batch?.topOf(id) ?? null,
    init(c) {
      ctx = c;
      setDrawSeason(c.mirror.clock.value.season);
      setSoilReader((x, z) => c.mirror.fertility(x, z));
      setRowReader((b) => rows.get(b.id) ?? {});
      setAgeReader((b) => ages.get(b.id) ?? 0);
      setWallReader((b) => wallNeighbors(c.mirror, b));
      setWaterReader(
        (x, z) => !!c.mirror.water(x, z),
        (b) => standLevel(c.mirror, b.def, b.x, b.z, b.rot),
      );
      batch = new KeyedBatch(c.scene, c.material);
      signs.relettered = () => c.invalidate();
      c.scene.add(signs.mesh);
      if (c.env) {
        painted = new WallSigns(c.env, () => c.invalidate());
        c.scene.add(painted.mesh);
      }
      hall = hallNow();
      rebuild();
    },
    update(change) {
      const roofed = hallNow();
      if (roofed !== hall) {
        hall = roofed;
        rebuild();
        return;
      }
      // Lots change with `village` (with plans and requests); only a real change in the lots'
      // fields rebuilds. A road beside a row or a garden changes its streets and walls.
      const lotsChanged = (change.village || change.full) && ctx && lotSignature(ctx.mirror) !== lotSig;
      if (
        change.full ||
        change.buildings ||
        lotsChanged ||
        change.rects.has('height') ||
        change.rects.has('occupant') ||
        change.rects.has('road')
      )
        rebuild();
      // A keeper's family can change without a building changing (a newcomer takes over).
      else if (change.residents && updateSigns()) ctx?.invalidate();
    },
    frame(dt) {
      // Orchards and farm trees follow the season.
      let seasonal = false;
      // The season on screen (a debug pin too), as the trees and the ground take it.
      if (ctx && setDrawSeason(ctx.env?.shown.season ?? ctx.mirror.clock.value.season)) {
        for (const b of ctx.mirror.buildings.values()) if (isSeasonal(b.def)) place(b);
        for (const g of gardens.values()) placeGarden(g);
        seasonal = true;
      }
      const swapped = updateLods(dt);
      return painted?.flush(roomBefore) || swapped || seasonal;
    },
    dispose() {
      batch?.dispose();
      signs.dispose();
      painted?.dispose();
    },
  };
}
