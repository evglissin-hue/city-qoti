// Painted walls: what a sign painter has left on the blank sides of the town's working buildings, straight on the brick
// or on a ground of its own color, and what the weather has left of it since (docs/spec/17-presentation.md, Small
// print). Every sign is one quad a hair off the wall, drawn as the wall is: the bricks, the sun, the lamps, the snow and
// the wet all come through it, for it is the wall's own material with paint on it. One sheet for all the signs, one
// draw for all the walls.
import { artKitId, NOISE_LAYER } from '@qoti/art';
import type { BuildingView } from '@qoti/sim';
import type { Matrix4 } from 'three';
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  LinearMipmapLinearFilter,
  Mesh,
  NoColorSpace,
  Vector3,
  type Texture,
} from 'three';
import type { BlankWall } from './blankWalls';
import { drawDef } from './defs';
import type { WorldEnv } from './env';
import { createWorldMaterial } from './material';
import { onSignFace, SIGN_FACE } from './signBoard';

/** One sign: a word to be read from across the green, and what one finds under it on the way past. */
export interface WallSign {
  big: string;
  small: string;
  /** A picture in a box of 24, solid parts first; `cut` is drawn out of them again. */
  picture?: { solid: readonly string[]; cut?: readonly string[] };
  /** On a ground of its own (a panel of color), or straight on the wall. */
  panel: boolean;
}

/** The painter's order book. */
// prettier-ignore
export const WALL_SIGNS: readonly WallSign[] = [
  { big: 'TEA', small: 'then everything else', panel: true, picture: {
    solid: ['M17 10.2h1.8a3 3 0 0 1 0 6H17v-2h1.6a1 1 0 0 0 0-2H17z', 'M3.4 8.4h14v5.4a5.4 5.4 0 0 1-5.4 5.4H8.8a5.4 5.4 0 0 1-5.4-5.4z', 'M2.4 20.2h16v1.4h-16z', 'M7.6 6.6c-1.4-1.6.8-2.6 0-4.4 2 1.4.4 2.8 1.2 4.4zM11.6 6.6c-1.4-1.6.8-2.6 0-4.4 2 1.4.4 2.8 1.2 4.4z'],
    cut: ['M5 10.2h10.8'] } },
  { big: 'DO NOT PAINT', small: 'on this wall', panel: false },
  { big: 'BREAD', small: 'as advertised', panel: false, picture: {
    solid: ['M2 13c.4-4.4 4.8-6.4 10-6.4S21.600 8.600 22 13c-.4 4.400-4.800 6-10 6s-9.600-1.600-10-6z'],
    cut: ['M6.6 9.400c1.400 1.400 1.800 3.400 1.400 5.600M11 8.400c1.400 1.600 1.800 3.800 1.400 6.200M15.400 9.200c1.200 1.400 1.600 3.200 1.200 5.200'] } },
  { big: 'SOAP', small: 'you know who you are', panel: true, picture: {
    solid: ['M5.600 11.400h9.800a3.200 3.200 0 0 1 3.200 3.200v3a3.200 3.200 0 0 1-3.200 3.200H5.600a3.200 3.200 0 0 1-3.200-3.200v-3a3.200 3.200 0 0 1 3.200-3.200z', 'M18 4.200a3 3 0 1 1-.01 0zM11.800 4.800a2 2 0 1 1-.01 0zM15 2.200a1.200 1.200 0 1 1-.01 0z'],
    cut: ['M6.600 16h7.800'] } },
  { big: 'PIES', small: 'contents within', panel: false, picture: {
    solid: ['M2.600 14.400C3 9.600 7 7 12 7s9 2.600 9.400 7.400z', 'M4 15.800h16l-1.800 5H5.800z', 'M10.400 5.400c-1.200-1.400.8-2.200 0-3.800 1.800 1.200.4 2.400 1.200 3.800zM14 5.400c-1.200-1.400.8-2.200 0-3.800 1.800 1.200.4 2.400 1.200 3.800z'],
    cut: ['M9 10.600l1.200 1.400M12 9.800v1.800M15 10.600L13.800 12'] } },
  { big: 'HONEY', small: 'the bees have been paid', panel: true, picture: {
    solid: ['M12 7.600c3.400 0 5.400 2.800 5.400 6.400S15 21 12 21s-5.400-3.400-5.400-7S8.600 7.600 12 7.600z', 'M10.200 7.800C8 8.600 4 8.200 3.200 5.600 2.600 3.200 6.400 2.600 8.800 4.600c1 .8 1.600 2 1.400 3.200zM13.800 7.800c2.200.8 6.200.4 7-2.200.6-2.400-3.200-3-5.600-1-1 .8-1.600 2-1.400 3.200z'],
    cut: ['M7 12.200h10M7 16h10'] } },
  { big: 'CIDER', small: 'kindly sit down first', panel: false, picture: {
    solid: ['M6.400 2.800h11.200c2.400 4.800 2.400 13.600 0 18.400H6.400C4 16.400 4 7.600 6.400 2.800z'],
    cut: ['M4.600 7.200h14.800M4.600 16.800h14.800', 'M12 9.600v4.800'] } },
  { big: 'CANDLES', small: 'open after dark', panel: true, picture: {
    solid: ['M8.600 9.600h6.800V21H8.600z', 'M12 1.800c2 2.200 2.800 3.600 2.200 5-.4 1.200-1.200 1.800-2.200 1.800s-1.800-.6-2.200-1.800c-.6-1.400.2-2.800 2.200-5z', 'M5 21h14v1.400H5z'],
    cut: ['M10.800 12v3.200'] } },
  { big: 'JAM', small: 'today, for once', panel: true, picture: {
    solid: ['M6 4.600h12v3H6z', 'M7.200 8.800h9.600a2.400 2.400 0 0 1 2.400 2.400v7.400a2.400 2.400 0 0 1-2.400 2.400H7.200a2.400 2.400 0 0 1-2.400-2.400v-7.400a2.400 2.400 0 0 1 2.400-2.400z'],
    cut: ['M8.400 12.600h7.200v4.600H8.400z'] } },
  { big: 'WOOL', small: 'previously on a sheep', panel: false, picture: {
    solid: ['M11.600 3.600a8.400 8.400 0 1 1-.01 0z', 'M17.400 18.600c1.400 1.600 3 2.200 5 1.800v1.400c-2.800.6-5-.2-6.600-2z'],
    cut: ['M4.600 9.800c4.600-.2 9.600 3 12 8.800M7 6c5.200.4 10.400 4 12.400 9.600M4 13.800c3.400.2 6.400 2.200 8.200 5.800'] } },
  { big: 'CHEESE', small: 'older than it looks', panel: true, picture: {
    solid: ['M2.600 12 16.400 4.600c2.800 1.600 4.600 4.200 5 7.400z', 'M2.600 13.200h18.800V20H2.600z'],
    cut: ['M8 15.200a1.200 1.200 0 1 0 .01 0zM14.600 16.400a.9.900 0 1 0 .01 0z'] } },
  { big: 'THIS WALL TO LET', small: 'inquire round the front', panel: false },
  { big: 'BOOTS', small: 'two to a pair', panel: true, picture: {
    solid: ['M7 2.600h7v8.800c0 1.500 1 2.200 2.600 2.700 2.600.8 4.800 1.900 4.800 4.500V20H7z', 'M6.400 21h15.400v1.600H6.400z'],
    cut: ['M10 6h4M10 9h4'] } },
  { big: 'FISH', small: 'it was this big', panel: false, picture: {
    solid: ['M1.800 12.200C4.200 7.400 8.600 5.400 12.600 5.800c2.700.3 4.500 2.200 5.600 4.300l3.700-3.500c.6 3.500.6 7.600 0 11.200l-3.700-3.500c-1.100 2.200-2.900 4-5.600 4.300-4 .4-8.400-1.600-10.800-6.400z'],
    cut: ['M6.600 11a.5.500 0 1 0 .01 0z', 'M10.400 8.800c1.200 2.200 1.200 4.800 0 7'] } },
  { big: 'UMBRELLAS', small: 'it is about to', panel: true, picture: {
    solid: ['M12 3c5.800 0 9.800 4 10 9.800-1.600-1.600-3.600-1.600-5 0-1.400-1.600-3.600-1.600-5 0-1.400-1.600-3.600-1.600-5 0-1.400-1.600-3.400-1.600-5 0C2.200 7 6.200 3 12 3z', 'M11.200 12h1.600v7.400a2.800 2.800 0 0 1-5.600 0h1.600a1.200 1.200 0 0 0 2.400 0z', 'M11.300 1h1.400v2.400h-1.400z'],
    cut: ['M12 4.600c-1.800 2.400-2.400 4.600-2.400 6.600M12 4.600c1.800 2.400 2.400 4.600 2.400 6.600'] } },
  { big: 'CLOCKS MENDED', small: 'come back later', panel: false },
  { big: 'HATS', small: 'one head at a time', panel: true, picture: {
    solid: ['M6.200 3.400c3.400-1 8.200-1 11.600 0l-.8 12H7z', 'M1.800 17.400c0-1.400 1.600-1.600 3.600-1.200 4 .8 9.200.8 13.200 0 2-.4 3.600-.2 3.600 1.200 0 2.200-4.800 3.600-10.200 3.600S1.800 19.600 1.800 17.400z'],
    cut: ['M7.200 12.200c3 .6 6.600.6 9.600 0'] } },
  { big: 'COAL', small: 'with warm regards', panel: false, picture: {
    solid: ['M2.400 20.800l.9-6 3.900-3.700 4.500.7L13 7.300l4.700-.9 3.700 3.500.4 5.700-1.700 5.200z'],
    cut: ['M7.600 13.400l2.800 1.300M15.800 9.200l-1.300 3.400M12.400 18l3.700-1.500'] } },
];

/** What a sign is painted with, linear: its ground, its letters, the shade they throw. */
interface Inks {
  ground: number;
  letter: number;
  shade: number;
  /** For which walls: dark ones (brick, timber), light ones (plaster, pale stone), or a panel on either. */
  on: 'dark' | 'light' | 'panel';
}
const INKS: readonly Inks[] = [
  { ground: 0xf1e6cb, letter: 0xf3e9d2, shade: 0x2a2026, on: 'dark' },
  { ground: 0xf1e6cb, letter: 0xf0d79a, shade: 0x33211f, on: 'dark' },
  { ground: 0x24395c, letter: 0x263a5e, shade: 0xc9964a, on: 'light' },
  { ground: 0x6d2a2c, letter: 0x74292b, shade: 0xd0a765, on: 'light' },
  { ground: 0x21503f, letter: 0xf3e7c9, shade: 0x0f2a22, on: 'panel' },
  { ground: 0x27406b, letter: 0xf4e8cb, shade: 0x14223c, on: 'panel' },
  { ground: 0xefe1bd, letter: 0x6b2a2b, shade: 0xc7a566, on: 'panel' },
  { ground: 0xd8a03c, letter: 0x37232b, shade: 0xa4701d, on: 'panel' },
];

/** The sheet: three signs to a row. (Drawn in a space of 384 by 192, whatever a cell's own texels.) */
const CELL_W = 384;
const CELL_H = 192;
const TEXELS = 5 / 6;
const COLS = 3;
const ROWS = Math.ceil(WALL_SIGNS.length / COLS);
/** A sign's width to its height. */
export const SIGN_ASPECT = CELL_W / CELL_H;
/** The tallest one is painted, and how much bare wall it keeps round it (tiles). */
const MOST_HIGH = 1.1;
const MARGIN = 0.05;
/** How far out a sign may be drawn to fill a long wall. */
const DRAWN_OUT = 1.22;
/** How far off the wall the quad stands. */
const OFF = 0.005;

// The sheet holds three masks: ground in red, letters in green, their shade in blue.
const GROUND = '#f00';
const LETTER = '#0f0';
const SHADE = '#00f';

const face = (size: number, weight = 700): string => `${weight} ${size}px ${SIGN_FACE}`;

/** Letters a word as wide as `room` lets it, drawn out or drawn in a little to fill it. */
function lettered(
  g: CanvasRenderingContext2D,
  text: string,
  cx: number,
  base: number,
  size: number,
  room: number,
  color: string,
  shade: number,
): void {
  g.font = face(size);
  const wide = g.measureText(text).width;
  const s = Math.min(1.42, room / Math.max(1, wide));
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  for (const [d, ink] of shade > 0
    ? ([
        [shade, SHADE],
        [0, color],
      ] as const)
    : ([[0, color]] as const)) {
    g.save();
    g.translate(cx + d, base + d);
    g.scale(s, 1);
    g.fillStyle = ink;
    g.fillText(text, 0, 0);
    g.restore();
  }
}

/** Paints one sign's masks into its cell. */
function paintSign(g: CanvasRenderingContext2D, sign: WallSign, x: number, y: number): void {
  g.save();
  g.beginPath();
  g.rect(x, y, CELL_W, CELL_H);
  g.clip();
  g.clearRect(x, y, CELL_W, CELL_H);
  g.translate(x, y);
  const under = sign.panel ? GROUND : null;
  if (sign.panel) {
    // The panel, its corners bitten off, and a line set in from its edge.
    const bitten = (m: number, c: number): void => {
      g.beginPath();
      g.moveTo(m + c, m);
      g.lineTo(CELL_W - m - c, m);
      g.arc(CELL_W - m, m, c, Math.PI, Math.PI / 2, true);
      g.lineTo(CELL_W - m, CELL_H - m - c);
      g.arc(CELL_W - m, CELL_H - m, c, -Math.PI / 2, Math.PI, true);
      g.lineTo(m + c, CELL_H - m);
      g.arc(m, CELL_H - m, c, 0, -Math.PI / 2, true);
      g.lineTo(m, m + c);
      g.arc(m, m, c, Math.PI / 2, 0, true);
      g.closePath();
    };
    g.fillStyle = GROUND;
    bitten(5, 13);
    g.fill();
    g.strokeStyle = LETTER;
    g.lineWidth = 3;
    bitten(14, 13);
    g.stroke();
  } else {
    // Straight on the wall: a rule above and one below.
    g.fillStyle = LETTER;
    g.fillRect(16, 14, CELL_W - 32, 4);
    g.fillRect(16, CELL_H - 18, CELL_W - 32, 4);
  }
  let left = 24;
  if (sign.picture) {
    const k = 4.7;
    g.save();
    g.translate(28, 40);
    g.scale(k, k);
    g.fillStyle = LETTER;
    for (const d of sign.picture.solid) g.fill(new Path2D(d));
    // What is cut out of it shows what is under it.
    g.lineWidth = 1.5;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    if (under) g.strokeStyle = under;
    else g.globalCompositeOperation = 'destination-out';
    for (const d of sign.picture.cut ?? []) g.stroke(new Path2D(d));
    g.restore();
    left = 148;
  }
  const room = CELL_W - left - 26;
  const cx = left + room / 2;
  // (A letter that hangs below its line, as a J does, wants the word smaller and higher.)
  g.font = face(96);
  const hangs = Math.max(0, g.measureText(sign.big).actualBoundingBoxDescent - 6);
  const size = sign.big.length > 9 ? 74 : 96 - hangs * 0.8;
  lettered(g, sign.big, cx, 112 - hangs * 0.8, size, room, LETTER, 5);
  lettered(g, sign.small, cx, 154, 33, room, LETTER, 0);
  g.restore();
}

/** The sheet of signs, lettered once and again when the letters' face has come. */
function signSheet(again: () => void): Texture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = CELL_W * COLS * TEXELS;
  canvas.height = CELL_H * ROWS * TEXELS;
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.scale(TEXELS, TEXELS);
  const t = new CanvasTexture(canvas);
  t.colorSpace = NoColorSpace;
  t.minFilter = LinearMipmapLinearFilter;
  t.anisotropy = 4;
  const all = (): void =>
    WALL_SIGNS.forEach((s, i) => paintSign(g, s, (i % COLS) * CELL_W, Math.floor(i / COLS) * CELL_H));
  all();
  onSignFace(() => {
    all();
    t.needsUpdate = true;
    again();
  });
  return t;
}

const VERTEX_HEAD = /* glsl */ `
attribute vec2 aSign;
attribute vec4 aSignAt;
varying vec4 vSign;
varying float vSignInk;
`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uWallSigns;
uniform vec3 uSignInks[${INKS.length * 3}];
varying vec4 vSign;
varying float vSignInk;
// Paint on a wall, and what the years have left of it: thin all over, off in flakes (the ground before the letters),
// and run where the rain runs.
vec3 qWallSign(vec3 wall) {
  vec3 s = texture2D(uWallSigns, vSign.xy).rgb;
  if (s.r + s.g + s.b < 0.004) return wall;
  vec4 w = texture(uPat, vec3(vSign.zw * 0.29 + 0.4, ${NOISE_LAYER}.0));
  float kept = smoothstep(0.3, 0.56, w.r * 0.45 + w.b * 0.55) * (1.0 - 0.3 * smoothstep(0.5, 0.74, w.g));
  int ink = int(vSignInk + 0.5) * 3;
  wall = mix(wall, uSignInks[ink], s.r * (0.34 + 0.52 * kept));
  wall = mix(wall, uSignInks[ink + 2], s.b * (0.25 + 0.5 * kept));
  return mix(wall, uSignInks[ink + 1], s.g * (0.46 + 0.48 * kept));
}
`;

const luminance = (c: readonly [number, number, number]): number =>
  0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

/** A stable number from a building's id. */
export function signHash(id: number, salt: number): number {
  let h = Math.imul((id | 0) ^ salt, 0x9e3779b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  return (h ^ (h >>> 13)) >>> 0;
}

/**
 * How many of its walls a building lends the sign painter: a shop two, whoever else has customers coming one, and one
 * townhouse in four the side nobody looks at. None where the players have chosen the wall's color themselves.
 */
export function wallsLent(b: BuildingView): number {
  const def = drawDef(b.def);
  if (!def || b.stage !== 'built' || b.custom?.wall) return 0;
  const kit = artKitId(def.art);
  if (kit === 'shop') return 2;
  if (LENDERS.has(kit)) return 1;
  return kit === 'townhouse' && signHash(b.id, 0x6c8e9cf5) % 4 === 0 ? 1 : 0;
}
const LENDERS: ReadonlySet<string> = new Set(['tavern', 'inn', 'theater', 'school', 'herbalist', 'workshop']);

/** The walls a building lends, and where it stands. */
export interface WallOffer {
  walls: readonly BlankWall[];
  most: number;
  matrix: Matrix4;
}

/** A sign on a wall: which, whose, and its middle, size and way out in the world. */
export interface PaintedWall {
  id: number;
  sign: number;
  wall: BlankWall;
  center: Vector3;
  normal: Vector3;
  width: number;
  height: number;
  /** The height of the wall's foot in the world. */
  foot: number;
}

/** One has to be able to stand back this far (tiles) to read a wall. */
const STAND_BACK = 1.5;

/**
 * The first page of the order book each lender is on, by the order they were built in: whoever builds next takes the
 * next one, so no sign is up twice among so many walls, and nobody's changes because somebody else built.
 */
export function pagesOf(buildings: Iterable<BuildingView>): Map<number, number> {
  const out = new Map<number, number>();
  let page = 0;
  for (const b of [...buildings].sort((x, y) => x.id - y.id)) {
    const most = wallsLent(b);
    if (most < 1) continue;
    out.set(b.id, page);
    page += most;
  }
  return out;
}

/**
 * The signs on the walls: for each building the walls most to be seen (`room`: how far one can stand back from a place,
 * going the way it faces), and on them the signs from its page on.
 */
export function signsOn(
  offers: ReadonlyMap<number, WallOffer>,
  pages: ReadonlyMap<number, number>,
  room: (id: number, at: Vector3, out: Vector3) => number,
): PaintedWall[] {
  const out: PaintedWall[] = [];
  for (const id of [...offers.keys()].sort((a, b) => a - b)) {
    const { walls, most, matrix } = offers.get(id)!;
    const page = pages.get(id);
    if (page === undefined) continue;
    walls
      .map((wall) => {
        const normal = new Vector3(wall.nx, 0, wall.nz).transformDirection(matrix);
        const center = new Vector3(wall.x, wall.y, wall.z).applyMatrix4(matrix);
        const back = room(id, center, normal);
        return { wall, normal, center, worth: back < STAND_BACK ? 0 : wall.width * wall.height * (2 + back) };
      })
      .filter((w) => w.worth > 0)
      .sort((a, b) => b.worth - a.worth)
      .slice(0, most)
      .forEach(({ wall, normal, center }, i) => {
        const height = Math.min(MOST_HIGH, wall.height - 2 * MARGIN, (wall.width - 2 * MARGIN) / SIGN_ASPECT);
        const width = Math.min(wall.width - 2 * MARGIN, height * SIGN_ASPECT * DRAWN_OUT);
        const sign = (page + i) % WALL_SIGNS.length;
        out.push({ id, sign, wall, center, normal, width, height, foot: matrix.elements[13]! });
      });
  }
  return out;
}

/** Which inks a sign takes on a wall of that color. */
export function inksFor(id: number, sign: WallSign, color: readonly [number, number, number]): number {
  const on = sign.panel ? 'panel' : luminance(color) < 0.3 ? 'dark' : 'light';
  const sets = INKS.map((s, i) => [s, i] as const).filter(([s]) => s.on === on);
  return sets[signHash(id, 0x2f6e2b1) % sets.length]![1];
}

/** All the town's painted walls, in one draw. */
export class WallSigns {
  readonly mesh: Mesh;
  private readonly offers = new Map<number, WallOffer>();
  private pages = new Map<number, number>();
  private dirty = false;
  private drawn = '';

  constructor(env: WorldEnv, relettered: () => void) {
    const material = createWorldMaterial(env);
    const patch = material.onBeforeCompile;
    const inks = INKS.flatMap((i) => [new Color(i.ground), new Color(i.letter), new Color(i.shade)]);
    const sheet = { value: null as Texture | null };
    material.onBeforeCompile = (shader, renderer) => {
      patch.call(material, shader, renderer);
      sheet.value ??= signSheet(relettered);
      shader.uniforms.uWallSigns = sheet;
      shader.uniforms.uSignInks = { value: inks };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${VERTEX_HEAD}`)
        .replace(
          'vQUp = transformed.y;',
          'vQUp = aSignAt.z;\nvSign = vec4(aSign, aSignAt.xy);\nvSignInk = aSignAt.w;',
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('diffuseColor.rgb = qKitSurface(', 'diffuseColor.rgb = qKitSurface(qWallSign(')
        .replace('qWallSign(diffuseColor.rgb);', 'qWallSign(diffuseColor.rgb));')
        .replace('// The pattern laid on a face', `${FRAGMENT}\n// The pattern laid on a face`);
    };
    material.customProgramCacheKey = () => 'qoti-wall-signs';
    material.polygonOffset = true;
    material.polygonOffsetFactor = -2;
    this.mesh = new Mesh(new BufferGeometry(), material);
    this.mesh.name = 'wall-signs';
    this.mesh.userData.noCast = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  /** What a building has to offer (nothing: null). */
  set(id: number, walls: readonly BlankWall[] | null, most: number, matrix: Matrix4): void {
    if (!walls?.length || most < 1) {
      this.delete(id);
      return;
    }
    const old = this.offers.get(id);
    if (old && old.walls === walls && old.most === most && old.matrix.equals(matrix)) return;
    this.offers.set(id, { walls, most, matrix: matrix.clone() });
    this.dirty = true;
  }

  delete(id: number): void {
    if (this.offers.delete(id)) this.dirty = true;
  }

  /** The town has changed: who lends a wall, and whose wall another now hides. */
  town(buildings: Iterable<BuildingView>): void {
    this.pages = pagesOf(buildings);
    this.dirty = true;
  }

  /** Paints what there is to paint; true when anything on a wall changed. */
  flush(room: (id: number, at: Vector3, out: Vector3) => number): boolean {
    if (!this.dirty) return false;
    this.dirty = false;
    const signs = signsOn(this.offers, this.pages, room);
    const key = signs
      .map((s) => `${s.id}:${s.sign}:${s.center.toArray().map((v) => v.toFixed(2))}:${s.width.toFixed(2)}`)
      .join('|');
    if (key === this.drawn) return false;
    this.drawn = key;
    this.mesh.geometry.dispose();
    this.mesh.geometry = signGeometry(signs);
    this.mesh.visible = signs.length > 0;
    return true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as { dispose(): void }).dispose();
  }
}

/** Each sign's quad, in the world, with its wall's own color and surface under the paint. */
export function signGeometry(signs: readonly PaintedWall[]): BufferGeometry {
  const n = signs.length;
  const pos = new Float32Array(n * 12);
  const nor = new Float32Array(n * 12);
  const col = new Float32Array(n * 12);
  const surf = new Uint8Array(n * 4);
  const sheet = new Float32Array(n * 8);
  const at = new Float32Array(n * 16);
  const index = new Uint16Array(n * 6);
  const right = new Vector3();
  const p = new Vector3();
  signs.forEach((s, i) => {
    right.set(s.normal.z, 0, -s.normal.x);
    const ink = inksFor(s.id, WALL_SIGNS[s.sign]!, s.wall.color);
    for (let k = 0; k < 4; k++) {
      const u = k === 0 || k === 3 ? 0 : 1;
      const v = k < 2 ? 0 : 1;
      const o = i * 4 + k;
      p.copy(s.center)
        .addScaledVector(s.normal, OFF)
        .addScaledVector(right, (u - 0.5) * s.width);
      p.y += (v - 0.5) * s.height;
      p.toArray(pos, o * 3);
      s.normal.toArray(nor, o * 3);
      col.set(s.wall.color, o * 3);
      surf[o] = s.wall.surface;
      sheet[o * 2] = ((s.sign % COLS) + u) / COLS;
      sheet[o * 2 + 1] = 1 - (Math.floor(s.sign / COLS) + 1 - v) / ROWS;
      at.set([(u - 0.5) * s.width + s.id * 0.37, p.y, p.y - s.foot, ink], o * 4);
    }
    index.set(
      [0, 1, 2, 0, 2, 3].map((k) => i * 4 + k),
      i * 6,
    );
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('normal', new BufferAttribute(nor, 3));
  g.setAttribute('color', new BufferAttribute(col, 3));
  g.setAttribute('surface', new BufferAttribute(surf, 1));
  g.setAttribute('glow', new BufferAttribute(new Float32Array(n * 4), 1));
  g.setAttribute('aSign', new BufferAttribute(sheet, 2));
  g.setAttribute('aSignAt', new BufferAttribute(at, 4));
  g.setIndex(new BufferAttribute(index, 1));
  return g;
}
