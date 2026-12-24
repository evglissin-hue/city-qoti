// Picker portraits: each building and decor piece drawn from its own art kit, a little diorama on a
// round patch of meadow, in the same warm light as the valley. Drawn once per piece on an offscreen
// canvas of its own (so the valley's renderer never waits), a few per frame into the cells of one
// sheet, which is read back once when it is full or the queue runs dry (thumbSheet.ts says why),
// then cached as image URLs for the session. The offscreen context is released when the queue runs dry.
import { createKitMaterial, palette, plantingOf } from '@qoti/art';
import { signal, type Signal } from '@preact/signals';
import {
  Box3,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Sphere,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
  type Material,
} from 'three';
import { content } from '@qoti/content';
import { createWorldEnv, type WorldEnv } from './env';
import { buildingGeometry, decorGeometry, treeGeometry } from './kitGeometry';
import { lightingAt } from './lighting';
import { LOOK_TONE_MAPPING } from './look';
import { herbTexture } from './herbSheet';
import { createFloraMaterial, sownCards } from './layers/flora';
import { portraitDay, portraitPlants, sownBounds } from './planting';
import { createCrownMaterial } from './treeMaterial';
import { shaderChecks } from './shaderChecks';
import { cellPixels, cellRect, type SheetShape } from './thumbSheet';

/** Portrait size in pixels; cards show it at about half, so it stays crisp on Retina screens. */
const SIZE = 128;
/** The offscreen canvas: sixteen portraits' cells, read back together. */
const SHEET: SheetShape = { cols: 4, rows: 4, size: SIZE };
/** Portraits drawn per animation frame. */
const PER_FRAME = 3;
/** The camera looks down at the valley's default angle, a little closer. */
const PITCH = 0.62;
const YAW = -0.72;

/** 'tree' is a forest species by its tree table id, drawn with the crown material in summer. */
export type ThumbnailKind = 'building' | 'decor' | 'tree';

const cache = new Map<string, Signal<string | null>>();
const queue: { key: string; kind: ThumbnailKind; id: string }[] = [];
let renderer: WebGLRenderer | null = null;
let scene: Scene | null = null;
let camera: PerspectiveCamera | null = null;
let material: MeshStandardMaterial | null = null;
/** The trees' leaf cards need the crown material (the kit material draws only their cores). */
let crown: Material | null = null;
/** And what grows in a piece of decor or on a lot, the garden's, on a day that suits it. */
let garden: { material: Material; flowers: Material; env: WorldEnv } | null = null;
let base: Mesh | null = null;
let scheduled = false;
let failed = false;
let releaseTimer: ReturnType<typeof setTimeout> | null = null;
/** After each portrait: logs a program that failed to link (three's own check is off, shaderChecks.ts). */
let checkLinks: (() => void) | null = null;
/** The sheet's cells drawn since the last read, in order, and whether each drew. */
const sheet: { key: string; drew: boolean }[] = [];
/** A small 2D canvas (in memory, no GPU) that turns a cell's pixels into a PNG. */
let png: CanvasRenderingContext2D | null = null;

/**
 * The portrait of a building or decor def as an image URL, or null until it is drawn (or when the
 * browser cannot draw it; cards then simply show no picture).
 */
export function thumbnail(kind: ThumbnailKind, id: string): Signal<string | null> {
  const key = `${kind}:${id}`;
  let s = cache.get(key);
  if (!s) {
    s = signal<string | null>(null);
    cache.set(key, s);
    if (!failed) {
      queue.push({ key, kind, id });
      schedule();
    }
  }
  return s;
}

function schedule(): void {
  if (scheduled || typeof requestAnimationFrame === 'undefined') return;
  scheduled = true;
  requestAnimationFrame(drain);
}

function setup(): boolean {
  if (renderer) return true;
  try {
    const canvas = document.createElement('canvas');
    renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  } catch {
    failed = true;
    queue.length = 0;
    return false;
  }
  checkLinks = shaderChecks(renderer, location.search);
  renderer.setPixelRatio(1);
  renderer.setSize(SHEET.cols * SIZE, SHEET.rows * SIZE, false);
  renderer.setScissorTest(true);
  renderer.setClearColor(0x000000, 0);
  // The valley's own mid-morning, so a portrait is the piece as it will stand.
  const day = lightingAt(10);
  renderer.toneMapping = LOOK_TONE_MAPPING;
  renderer.toneMappingExposure = day.exposure * 1.06;
  renderer.outputColorSpace = SRGBColorSpace;
  scene = new Scene();
  scene.add(new HemisphereLight(day.hemiSky, day.hemiGround, day.hemiIntensity));
  const sun = new DirectionalLight(day.sun, day.sunIntensity);
  sun.position.set(-3, 6, 4);
  scene.add(sun);
  const fill = new DirectionalLight(day.fill, day.fillIntensity);
  fill.position.set(4, 2, -3);
  scene.add(fill);
  camera = new PerspectiveCamera(26, 1, 0.05, 200);
  material = createKitMaterial();
  crown = createCrownMaterial(createWorldEnv(camera));
  const env = createWorldEnv(camera);
  garden = {
    env,
    material: createCrownMaterial(env, { skirt: false, leafFall: true, garden: true }),
    flowers: createFloraMaterial(env, herbTexture(), { value: 1e4 }),
  };
  // A round patch of meadow with a darker earthy rim, like a game piece's base.
  const patch = new CylinderGeometry(1, 0.94, 0.12, 40);
  const colors: number[] = [];
  const pos = patch.getAttribute('position');
  const grass = new Color(palette.meadow);
  const earth = new Color(palette.soil);
  for (let i = 0; i < pos.count; i++) {
    const c = pos.getY(i) > 0.05 ? grass : earth;
    colors.push(c.r, c.g, c.b);
  }
  patch.setAttribute('color', new Float32BufferAttribute(colors, 3));
  base = new Mesh(patch, new MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  return true;
}

function geometryOf(kind: ThumbnailKind, id: string): BufferGeometry {
  if (kind === 'tree') return treeGeometry(content.treeById.get(id)?.species ?? 1, 3);
  return kind === 'building' ? buildingGeometry(id) : decorGeometry(id);
}

/** Draws one portrait into the sheet's cell `index`; false when there was nothing to draw with. */
function draw(kind: ThumbnailKind, id: string, index: number): boolean {
  if (!renderer || !scene || !camera || !material || !base) return false;
  const g = geometryOf(kind, id);
  const box = new Box3();
  const piece = new Group();
  if (g.getAttribute('position').count) {
    g.computeBoundingBox();
    if (g.boundingBox) box.copy(g.boundingBox);
    piece.add(new Mesh(g, kind === 'tree' && crown ? crown : material));
  }
  // What grows in it, in the garden's own paint (its leaves stand a little out of its geometry).
  const planting = plantingOf(g);
  const plants = garden ? portraitPlants(planting) : [];
  if (garden) garden.env.year.value = portraitDay(planting);
  for (const p of plants) {
    const mesh = new Mesh(p.geometry, garden!.material);
    mesh.applyMatrix4(p.matrix);
    piece.add(mesh);
    p.geometry.computeBoundingBox();
    box.union(p.geometry.boundingBox!.clone().applyMatrix4(p.matrix).expandByScalar(0.05));
  }
  if (garden) box.union(sownBounds(planting.sown, garden.env.year.value));
  if (box.isEmpty()) box.set(new Vector3(), new Vector3(1, 1, 1));
  // (A plant's roots go nowhere: it stands on the patch.)
  if (plants.length) box.min.y = Math.max(0, box.min.y);
  const center = box.getCenter(new Vector3());
  const size = box.getSize(new Vector3());
  // Stand the piece in the middle of its patch.
  piece.position.set(-center.x, -box.min.y, -center.z);
  const footprint = Math.max(size.x, size.z);
  const r = footprint * 0.64 + 0.05;
  base.scale.set(r, 1, r);
  base.position.set(0, -0.06, 0);
  scene.add(piece, base);
  // The flowers are cards, and a card stands in the scene's own space.
  piece.updateMatrixWorld();
  const cards = garden && sownCards(planting.sown, piece.matrixWorld, garden.env.year.value);
  const flowers = cards ? new Mesh(cards, garden!.flowers) : null;
  if (flowers) {
    flowers.frustumCulled = false;
    scene.add(flowers);
  }
  const sphere = new Sphere();
  new Box3(new Vector3(-r, -0.12, -r), new Vector3(r, size.y, r)).getBoundingSphere(sphere);
  const dist = (sphere.radius / Math.sin((camera.fov * Math.PI) / 360)) * 0.84;
  const look = new Vector3(0, sphere.center.y * 0.9, 0);
  camera.position.set(
    look.x + Math.sin(YAW) * Math.cos(PITCH) * dist,
    look.y + Math.sin(PITCH) * dist,
    look.z + Math.cos(YAW) * Math.cos(PITCH) * dist,
  );
  camera.lookAt(look);
  camera.near = Math.max(0.01, dist - sphere.radius * 2);
  camera.far = dist + sphere.radius * 2;
  camera.updateProjectionMatrix();
  const cell = cellRect(SHEET, index);
  renderer.setViewport(cell.x, cell.y, SIZE, SIZE);
  renderer.setScissor(cell.x, cell.y, SIZE, SIZE);
  renderer.render(scene, camera);
  checkLinks?.();
  scene.remove(piece, base);
  if (flowers) scene.remove(flowers);
  cards?.dispose();
  for (const p of plants) p.geometry.dispose();
  return true;
}

/** Reads the sheet back in one go and hands each drawn cell's portrait to its card. */
function readSheet(): void {
  if (!sheet.length) return;
  let pixels: Uint8Array | null = null;
  if (renderer) {
    const gl = renderer.getContext();
    pixels = new Uint8Array(SHEET.cols * SHEET.rows * SIZE * SIZE * 4);
    try {
      gl.readPixels(0, 0, SHEET.cols * SIZE, SHEET.rows * SIZE, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    } catch {
      pixels = null;
    }
  }
  for (let i = 0; i < sheet.length; i++) {
    const { key, drew } = sheet[i]!;
    let url: string | null = null;
    if (drew && pixels) {
      try {
        url = encode(cellPixels(SHEET, pixels, i));
      } catch {
        url = null;
      }
    }
    const s = cache.get(key);
    if (s) s.value = url;
  }
  sheet.length = 0;
}

/** A cell's pixels (rows from the top, straight alpha) as a PNG data URL. */
function encode(pixels: Uint8ClampedArray<ArrayBuffer>): string {
  if (!png) {
    const canvas = document.createElement('canvas');
    canvas.width = SIZE;
    canvas.height = SIZE;
    // Read often: the browser keeps it in memory, so the PNG needs no trip to the GPU.
    png = canvas.getContext('2d', { willReadFrequently: true });
    if (!png) throw new Error('no 2D canvas');
  }
  png.putImageData(new ImageData(pixels, SIZE, SIZE), 0, 0);
  return png.canvas.toDataURL('image/png');
}

function drain(): void {
  scheduled = false;
  if (!queue.length) return;
  if (!setup()) return;
  for (let i = 0; i < PER_FRAME && queue.length; i++) {
    const job = queue.shift()!;
    let drew: boolean;
    try {
      drew = draw(job.kind, job.id, sheet.length);
    } catch {
      drew = false;
    }
    sheet.push({ key: job.key, drew });
    if (sheet.length === SHEET.cols * SHEET.rows) readSheet();
  }
  if (!queue.length) readSheet();
  if (queue.length) schedule();
  else {
    if (releaseTimer) clearTimeout(releaseTimer);
    releaseTimer = setTimeout(release, 4000);
  }
}

/** Frees the offscreen context once nothing is waiting; a later request sets it up again. */
function release(): void {
  releaseTimer = null;
  if (queue.length || !renderer) return;
  base?.geometry.dispose();
  (base?.material as MeshStandardMaterial | undefined)?.dispose();
  material?.dispose();
  crown?.dispose();
  garden?.material.dispose();
  garden?.flowers.dispose();
  renderer.dispose();
  renderer.forceContextLoss();
  renderer = null;
  checkLinks = null;
  scene = null;
  camera = null;
  material = null;
  crown = null;
  garden = null;
  base = null;
}
