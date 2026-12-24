// Overlays (docs/spec/13-ledger.md, Reports and overlays; 17-presentation.md, Accessibility): ground-
// draped layers of their own, never edits to the terrain shader.
// - 'charm' and 'charm:<category>': a colorblind-safe ramp (viridis: dark violet to yellow, so
//   lightness alone tells low from high); noise reads the other way round (quiet is yellow).
// - 'coverage': well water circles (radius from content) colored by load against capacity, and
//   homes tinted by whether any well reaches them.
// - 'flows': animated chevrons along arcs between buildings, weighted by deliveries.
// - 'status': building status icons from BuildingStatus bits.
// - 'fields': each farmhouse's reach, the field tiles it tends, and the soil within reach.
// - C4E 'zones': zone tints (the zone's own token color) with every lot outlined, solid when built
//   on, dashed while it waits; 'traffic': road tiles by cart passes this hour against the road's
//   capacity; 'land': lots by desirability (land value) and charm elsewhere in zoned land; 'needs':
//   homes by how content their households are, ringed in their tier's color. All on the same
//   colorblind-safe ramp as charm, so lightness tells low from high.
// `highlight()` draws a soft disc and ring, or tinted tiles, for wish areas and pattern sites.
import { palette } from '@qoti/art';
import { content } from '@qoti/content';
import { drawDef } from '../defs';
import {
  AGENT_STRIDE,
  AgentFlags,
  CHUNK_SIZE,
  CHUNKS_PER_SIDE,
  Deposit,
  FIELD_GOOD_FERTILITY,
  FIELD_MIN_FERTILITY,
  footprintSize,
  HABITAT_IDS,
  MAP_SIZE,
  type LayerName,
  type Rect,
} from '@qoti/sim';
import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  ShaderMaterial,
  Vector3,
  type Material,
} from 'three';
import type { Mirror } from '../../state/mirror';
import { inkStrength, routeEdges, townInk, townLens } from '../overlayTown';
import { threadPath, tileOutline, townGlints, townRoutes, townSheet } from '../overlayTownDraw';
import { districtWash } from '../overlayDistrictDraw';
import { smokeArrows, smokeWash, smokingWorks } from '../overlaySmokeDraw';
import { watchedWash } from '../overlayThreatDraw';
import { chunkOfTile, floodTint, shelterShares } from '../overlayFloodDraw';
import { drapeGrid, drapeOutline, drapeRing, drapeTiles, groundY, mergeDrapes, type Rgba } from '../drape';
import { litGround } from '../litGround';
import { COUNT_ICONS, countIcon, iconAtlas, IconSprites, STATUS_ICONS } from '../icons';
import { calmMarks, type CalmMark } from '../calm';
import { buildingGeometry, standLevel } from '../kitGeometry';
import {
  signIcon,
  signsVisibility,
  stepFade,
  STATUS_ORDER,
  STATUS_PRIORITY,
  trackTroubles,
  type SinceMap,
} from '../signs';
import { levelY } from '../coords';
import type { LayerContext, RenderLayer } from './types';

export type HighlightArea =
  | { x: number; z: number; radius: number; tone?: 'hearth' | 'ledger' | 'both'; lit?: boolean }
  /** `outline` inks the tiles' edge with the faintest wash inside, in place of a filled block. */
  | {
      tiles: [number, number][];
      tone?: 'hearth' | 'ledger' | 'both';
      outline?: boolean;
      /**
       * The tiles are a route in walking order (a Thread's, door to door): drawn as the town
       * overlay's ochre dashes, bolder and on a pale edge, so it reads on a brown road; a step
       * between tiles that are not neighbors (the start of the next leg) is not drawn.
       */
      path?: boolean;
      /** A pool of light with a chalk line round it, seen through the houses too (litGround.ts). */
      lit?: boolean;
    }
  | null;

export interface OverlaysLayer extends RenderLayer {
  set(kind: string | null): void;
  /**
   * Once showed the waiting icons over sites in the Ledger. A site's waits are one of the
   * lasting troubles the signs show in every lens, so this changes nothing now (kept for its callers).
   */
  setSiteMarkers(on: boolean): void;
  /** Photo mode and a tea break step the signs back (the interface does the same). */
  setSignsQuiet(reason: 'duet' | 'photo' | 'stroll' | 'teaBreak', on: boolean): void;
  /**
   * The building whose sign is under a pointer, by its normalized device position (-1 to 1) and
   * the viewport's aspect ratio, or null. A sign counts as its building for picking.
   */
  pickSign(ndcX: number, ndcY: number, aspect: number): number | null;
  /** The buildings a sign stands for this frame (its group, the lead first), or just itself. */
  signGroup(id: number): number[];
  /**
   * Where the pointer rests over the valley (tiles), or null when it left, and the building whose
   * sign it rests on, if any: the signs near it (and a group under it) open up.
   */
  setHover(spot: { x: number; z: number } | null, signId: number | null): void;
  /** The signs on show and the counts on their groups' marks (for the shots and tests). */
  signsShown(): { signs: number; groups: number };
  highlight(area: HighlightArea): void;
  /** The overlay showing now. */
  readonly kind: string | null;
}

/** Deposit overlay colors, by the content's deposit name. */
const DEPOSIT_TINTS: Record<string, { deposit: number; color: number }> = {
  clay: { deposit: Deposit.clay, color: 0xc2643a },
  coal: { deposit: Deposit.coal, color: 0x2f2b28 },
  sand: { deposit: Deposit.sand, color: 0xe6cf8c },
  stone: { deposit: Deposit.stone, color: 0x8d949c },
};

/** Viridis, sampled at five stops: perceptually even and safe for every common color vision. */
const VIRIDIS = [0x440154, 0x3b528b, 0x21918c, 0x5ec962, 0xfde725].map((h) => new Color(h));

export function ramp(t: number, out = new Color()): Color {
  const v = Math.min(1, Math.max(0, t)) * (VIRIDIS.length - 1);
  const i = Math.min(VIRIDIS.length - 2, Math.floor(v));
  return out.copy(VIRIDIS[i]!).lerp(VIRIDIS[i + 1]!, v - i);
}

const CHARM_LAYERS: Record<string, LayerName> = {
  charm: 'charm',
  nature: 'charmNature',
  comfort: 'charmComfort',
  light: 'charmLight',
  view: 'charmView',
  noise: 'charmNoise',
};

/** Which status bits get an icon over a building with the Status overlay out: all of them. With no overlay out, `signs.ts` decides which lasting troubles show. */
export function shownStatusBits(kind: string | null, bits: number): number {
  return kind === 'status' ? bits : 0;
}

/** A sign's size in tiles (about two thirds of the Status overlay's badge) and its slow bob. */
const SIGN_SIZE = 0.42;
const SIGN_BOB = { amp: 0.14, speed: 1.15 };
/** The fewest groups of signs on show at the opening camera (more as it comes in). */
const SIGN_LEAST = 4;
/** The count tab's cell against the sign's, so its number reads at the opening camera. */
const COUNT_SCALE = 1.5;
/** The first four of `STATUS_PRIORITY` (no road, disrepair, no hands, an input missing) block. */
const BLOCKING_ICONS = new Set(STATUS_PRIORITY.slice(0, 4));
/** Seconds the pointer rests over an area before its signs open (a pass across does not). */
const HOVER_DWELL = 0.3;
const pickMid = new Vector3();
const pickEdge = new Vector3();

const TONES = {
  hearth: new Color(palette.hearth),
  ledger: new Color(palette.ledger),
  /** What is for both lanes, in the plum the card on the table prints it in. */
  both: new Color(0x9a5c90),
};

/** Zone overlay tints by the zone def's token (docs/spec/13-ledger.md, Zoning and growth). */
const ZONE_TOKENS: Record<string, number> = {
  rose: 0xe0868c,
  plum: 0x9a6aa6,
  teal: 0x3f9f9a,
  ochre: 0xd9a33e,
  moss: 0x7f9a52,
};

/** Tier colors for the needs overlay's rings, in TIERS order. */
const TIER_TONES: Record<string, number> = {
  settler: 0x8a6f58,
  craftsfolk: 0x3f7f7a,
  merchant: 0x7a5468,
  patron: 0xd6a73e,
};

function zoneColor(value: number): Color | null {
  const z = content.zoneByValue.get(value);
  return z ? new Color(ZONE_TOKENS[z.token] ?? 0x9a9a92) : null;
}

/** Logistics flows: a live view when the Mirror has one, otherwise an estimate from runtimes. */
export function flowsOf(mirror: Mirror): [from: number, to: number, units: number][] {
  const live = (mirror as unknown as { flows?: { value?: [number, number, number][] } }).flows?.value;
  if (live && live.length > 0) return live;
  const stores = [...mirror.buildings.values()].filter((b) => drawDef(b.def)?.tags?.includes('storehouse'));
  if (stores.length === 0) return [];
  const center = (id: number): [number, number] => {
    const b = mirror.buildings.get(id)!;
    const def = drawDef(b.def);
    const [w, d] = def ? footprintSize(def, b.rot) : [1, 1];
    return [b.x + w / 2, b.z + d / 2];
  };
  const nearest = (id: number): number => {
    const [x, z] = center(id);
    let best = stores[0]!.id;
    let bd = Infinity;
    for (const s of stores) {
      const [sx, sz] = center(s.id);
      const d = (sx - x) ** 2 + (sz - z) ** 2;
      if (d < bd) {
        bd = d;
        best = s.id;
      }
    }
    return best;
  };
  const flows: [number, number, number][] = [];
  for (const b of mirror.buildings.values()) {
    const def = drawDef(b.def);
    if (!b.rt || !def || def.tags?.includes('storehouse')) continue;
    const store = nearest(b.id);
    const out = b.rt.output.reduce((t, [, q]) => t + q, 0);
    if (out > 0) flows.push([b.id, store, out]);
    const inputs = def.methods?.[0]?.inputs.reduce((t, [, q]) => t + q, 0) ?? 0;
    if (inputs > 0) flows.push([store, b.id, inputs * 2]);
    const needs = b.rt.construction?.needs.reduce((t, [, q]) => t + q, 0) ?? 0;
    if (needs > 0) flows.push([store, b.id, needs]);
    if (def.tags?.includes('outlet')) flows.push([store, b.id, 8]);
  }
  return flows;
}

const FLOW_VERTEX = /* glsl */ `
attribute float along;
attribute float side;
attribute float weight;
varying float vAlong;
varying float vSide;
varying float vWeight;
void main() {
  vAlong = along;
  vSide = side;
  vWeight = weight;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FLOW_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform vec3 uColor;
uniform float uStrength;
varying float vAlong;
varying float vSide;
varying float vWeight;
void main() {
  // Chevrons marching from source to destination: a V across the ribbon in each repeat.
  float u = fract(vAlong * 1.6 - uTime * 0.9);
  float v = abs(vSide);
  float d = u - v * 0.45;
  float chevron = step(0.0, d) * step(d, 0.32);
  float edge = smoothstep(1.0, 0.75, v);
  float a = (0.28 + chevron * 0.72) * edge;
  if (a < 0.02) discard;
  gl_FragColor = vec4(mix(uColor, vec3(1.0, 0.97, 0.88), chevron * 0.35), a * 0.92 * uStrength);
  #include <colorspace_fragment>
}
`;

/** One colorblind-safe hue per habitat, in HABITAT_IDS order (Okabe and Ito). */
export const HABITAT_COLORS = [0xe69f00, 0x56b4e9, 0x009e73, 0x0072b2, 0xf0e442, 0xcc79a7];

export function overlaysLayer(): OverlaysLayer {
  let ctx: LayerContext | null = null;
  let kind: string | null = null;
  const group = new Group();
  group.renderOrder = 4;
  const sheet = new MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
    side: DoubleSide,
  });
  const flowMaterial = new ShaderMaterial({
    vertexShader: FLOW_VERTEX,
    fragmentShader: FLOW_FRAGMENT,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new Color(palette.ledger).lerp(new Color(0x7fd4a8), 0.35) },
      uStrength: { value: 1 },
    },
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
  });
  // The glints where an outlet sells: a still mark.
  const glintMaterial = sheet.clone();
  glintMaterial.opacity = 0.8;
  const hlMaterial = sheet.clone();
  // The line of a lit place, once more where a house hides it: faint, so it reads as behind the wall.
  const behindMaterial = sheet.clone();
  behindMaterial.depthTest = false;
  behindMaterial.opacity = 0.32;
  let status: IconSprites | null = null;
  let signs: IconSprites | null = null;
  /** The counts on a group's mark, drawn over its sign's shoulder. */
  let counts: IconSprites | null = null;
  /** Where the pointer rests, since when (layer time), and the sign it rests on. */
  let hover: { x: number; z: number; at: number; sign: number | null } | null = null;
  let shownCounts = 0;
  /** The signs the rule showed last frame (they hold their place a little longer). */
  let lastShown: ReadonlySet<number> = new Set();
  /** Each building's live troubles and when each began; what fades in or out over which roof. */
  const since: SinceMap = new Map();
  const fades = new Map<
    number,
    { icon: number; alpha: number; x: number; y: number; z: number; count: number }
  >();
  const quiet = { photo: false, teaBreak: false };
  /** The groups of signs this frame, by their lead's id (for the sign's hover card). */
  let signGroups = new Map<number, number[]>();
  /** The signs drawn this frame (for picking). */
  let drawnSigns: { id: number; x: number; y: number; z: number }[] = [];
  const charmChunks: (Mesh | null)[] = new Array<Mesh | null>(CHUNKS_PER_SIDE * CHUNKS_PER_SIDE).fill(null);
  const dirtyCharm = new Set<number>();
  let highlightGroup: Group | null = null;
  let highlightArea: HighlightArea = null;
  let time = 0;
  let statusRebuild = false;

  function add(geometry: BufferGeometry, material: Material = sheet, parent: Group = group): Mesh {
    const mesh = new Mesh(geometry, material);
    mesh.renderOrder = 4;
    mesh.userData.noCast = true;
    mesh.frustumCulled = false;
    parent.add(mesh);
    return mesh;
  }

  // The village overlays draw one sheet per lot or home; they are gathered and merged into a
  // single mesh, so a town of 150 homes costs one draw rather than 300.
  let gathered: BufferGeometry[] = [];

  /** Queues a sheet for the merged mesh; `under` puts it beneath the sheets queued so far. */
  function put(geometry: BufferGeometry, under = false): void {
    if (under) gathered.unshift(geometry);
    else gathered.push(geometry);
  }

  function merged(build: () => void): void {
    gathered = [];
    build();
    if (gathered.length > 0) add(mergeDrapes(gathered));
    gathered = [];
  }

  function clear(): void {
    for (const c of [...group.children]) {
      group.remove(c);
      (c as Mesh).geometry?.dispose();
    }
    charmChunks.fill(null);
    dirtyCharm.clear();
  }

  // --- Charm -----------------------------------------------------------------------------------------

  function charmLayer(): LayerName {
    const cat = kind?.startsWith('charm:') ? kind.slice(6) : 'charm';
    return CHARM_LAYERS[cat] ?? 'charm';
  }

  function charmChunk(i: number): void {
    if (!ctx) return;
    const m = ctx.mirror;
    const layer = charmLayer();
    const noise = layer === 'charmNoise';
    const cx = (i % CHUNKS_PER_SIDE) * CHUNK_SIZE;
    const cz = Math.floor(i / CHUNKS_PER_SIDE) * CHUNK_SIZE;
    const c = new Color();
    const tileValue = (x: number, z: number): number => {
      const tx = Math.min(MAP_SIZE - 1, Math.max(0, x));
      const tz = Math.min(MAP_SIZE - 1, Math.max(0, z));
      return m.water(tx, tz) ? -1 : m.charm(tx, tz, layer);
    };
    const g = drapeGrid(m, cx, cz, cx + CHUNK_SIZE, cz + CHUNK_SIZE, (x, z): Rgba => {
      let sum = 0;
      let n = 0;
      for (const [dx, dz] of [
        [-1, -1],
        [0, -1],
        [-1, 0],
        [0, 0],
      ] as const) {
        const v = tileValue(x + dx, z + dz);
        if (v < 0) continue;
        sum += v;
        n++;
      }
      if (n === 0) return [0, 0, 0, 0];
      const t = sum / n / 100;
      ramp(noise ? 1 - t : t, c);
      return [c.r, c.g, c.b, 0.66];
    });
    const old = charmChunks[i];
    if (old) {
      group.remove(old);
      old.geometry.dispose();
    }
    charmChunks[i] = add(g);
  }

  function markCharm(rect: Rect): void {
    const x0 = Math.max(0, Math.floor((rect[0] - 1) / CHUNK_SIZE));
    const z0 = Math.max(0, Math.floor((rect[1] - 1) / CHUNK_SIZE));
    const x1 = Math.min(CHUNKS_PER_SIDE - 1, Math.floor((rect[2] + 1) / CHUNK_SIZE));
    const z1 = Math.min(CHUNKS_PER_SIDE - 1, Math.floor((rect[3] + 1) / CHUNK_SIZE));
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) dirtyCharm.add(z * CHUNKS_PER_SIDE + x);
  }

  // --- Coverage, fields, flows, status ----------------------------------------------------------------

  function centerOf(id: number): [number, number, number] | null {
    const b = ctx?.mirror.buildings.get(id);
    if (!b || !ctx) return null;
    const def = drawDef(b.def);
    const [w, d] = def ? footprintSize(def, b.rot) : [1, 1];
    const level = standLevel(ctx.mirror, b.def, b.x, b.z, b.rot);
    return [b.x + w / 2, levelY(level), b.z + d / 2];
  }

  function coverage(): void {
    if (!ctx) return;
    const m = ctx.mirror;
    const homes = [...m.buildings.values()].filter((b) => drawDef(b.def)?.tags?.includes('home'));
    const residentsAt = new Map<number, number>();
    for (const r of m.residents.values()) residentsAt.set(r.homeId, (residentsAt.get(r.homeId) ?? 0) + 1);
    const covered = new Set<number>();
    for (const b of m.buildings.values()) {
      const cov = drawDef(b.def)?.coverage?.find((x) => x.kind === 'water');
      if (!cov) continue;
      const c = centerOf(b.id);
      if (!c) continue;
      const [cx, , cz] = c;
      let served = 0;
      for (const h of homes) {
        const hc = centerOf(h.id);
        if (!hc || (hc[0] - cx) ** 2 + (hc[2] - cz) ** 2 > cov.radius * cov.radius) continue;
        covered.add(h.id);
        served += residentsAt.get(h.id) ?? 0;
      }
      const load = cov.capacity ? served / cov.capacity : 0;
      const tint = new Color(load > 1 ? palette.warning : 0x4f9fd0);
      const r = cov.radius;
      add(
        drapeGrid(
          m,
          Math.floor(cx - r - 1),
          Math.floor(cz - r - 1),
          Math.ceil(cx + r + 1),
          Math.ceil(cz + r + 1),
          (x, z) => {
            const d = Math.sqrt((x - cx) ** 2 + (z - cz) ** 2);
            const a = d > r ? 0 : 0.16 + 0.14 * (d / r) ** 3;
            return [tint.r, tint.g, tint.b, a];
          },
        ),
      );
      add(drapeRing(m, cx, cz, r, 0.16, [tint.r, tint.g, tint.b, 0.9]));
      // A load gauge: an arc inside the ring, filled by served over capacity.
      if (cov.capacity) {
        const frac = Math.min(1, load);
        const g = drapeRing(m, cx, cz, r - 0.35, 0.22, [1, 1, 1, 0.85]);
        const idx = g.getIndex()!;
        g.setIndex(Array.from(idx.array).slice(0, Math.floor((idx.count / 6) * frac) * 6));
        add(g);
      }
    }
    for (const h of homes) {
      const def = drawDef(h.def);
      const [w, d] = def ? footprintSize(def, h.rot) : [1, 1];
      const ok = covered.has(h.id);
      const c = new Color(ok ? 0x4f9fd0 : palette.danger);
      add(drapeGrid(m, h.x, h.z, h.x + w, h.z + d, () => [c.r, c.g, c.b, ok ? 0.35 : 0.55], 0.06));
    }
  }

  function fields(): void {
    if (!ctx) return;
    const m = ctx.mirror;
    const owner = m.layers.fieldOwner as Int32Array | undefined;
    const gold = new Color(palette.mustard);
    if (owner) {
      let x0 = MAP_SIZE;
      let z0 = MAP_SIZE;
      let x1 = 0;
      let z1 = 0;
      for (let i = 0; i < owner.length; i++) {
        if (!owner[i]) continue;
        const x = i % MAP_SIZE;
        const z = Math.floor(i / MAP_SIZE);
        x0 = Math.min(x0, x);
        z0 = Math.min(z0, z);
        x1 = Math.max(x1, x + 1);
        z1 = Math.max(z1, z + 1);
      }
      if (x1 > x0) {
        add(
          drapeGrid(m, x0, z0, x1, z1, (x, z) => {
            let n = 0;
            for (const [dx, dz] of [
              [-1, -1],
              [0, -1],
              [-1, 0],
              [0, 0],
            ] as const) {
              const tx = x + dx;
              const tz = z + dz;
              if (tx >= 0 && tz >= 0 && tx < MAP_SIZE && tz < MAP_SIZE && owner[tz * MAP_SIZE + tx]) n++;
            }
            return [gold.r, gold.g, gold.b, n === 0 ? 0 : 0.2 + n * 0.08];
          }),
        );
      }
    }
    // The soil within each farm's reach, so it is plain where wheat grows well: deep green on rich
    // soil, pale sage on good, sandy on thin (slower), nothing where no field can go. Lightness
    // steps with the soil, so it reads without color too.
    const rich = new Color(0x3f7a3a);
    const good = new Color(0x8fb879);
    const thin = new Color(0xd9b98a);
    const soil: { x: number; z: number; rgba: Rgba }[] = [];
    const seen = new Set<number>();
    for (const b of m.buildings.values()) {
      const def = drawDef(b.def);
      const range = def?.methods?.find((x) => x.kind === 'farm')?.range;
      if (!range || !def) continue;
      const [w, d] = footprintSize(def, b.rot);
      for (let z = Math.max(0, b.z - range); z <= Math.min(MAP_SIZE - 1, b.z + d - 1 + range); z++) {
        for (let x = Math.max(0, b.x - range); x <= Math.min(MAP_SIZE - 1, b.x + w - 1 + range); x++) {
          const i = z * MAP_SIZE + x;
          if (seen.has(i) || owner?.[i]) continue;
          seen.add(i);
          if (m.water(x, z) || m.road(x, z) || m.occupant(x, z) || m.tree(x, z)) continue;
          const f = m.fertility(x, z);
          if (f < FIELD_MIN_FERTILITY) continue;
          const c = f >= 70 ? rich : f >= FIELD_GOOD_FERTILITY ? good : thin;
          soil.push({ x, z, rgba: [c.r, c.g, c.b, 0.34] });
        }
      }
    }
    if (soil.length) add(drapeTiles(m, soil, 0.1));
    for (const b of m.buildings.values()) {
      const def = drawDef(b.def);
      const range = def?.methods?.find((x) => x.kind === 'farm')?.range;
      if (!range) continue;
      const c = centerOf(b.id);
      if (c) add(drapeRing(m, c[0], c[2], range, 0.14, [gold.r, gold.g, gold.b, 0.95], undefined, 3));
    }
  }

  function flows(
    list: readonly [number, number, number][] | null = null,
    material: Material = flowMaterial,
    widthScale = 1,
  ): void {
    if (!ctx) return;
    list ??= flowsOf(ctx.mirror);
    const pos: number[] = [];
    const along: number[] = [];
    const side: number[] = [];
    const weight: number[] = [];
    const idx: number[] = [];
    const max = Math.max(1, ...list.map(([, , u]) => u));
    for (const [from, to, units] of list) {
      const a = centerOf(from);
      const b = centerOf(to);
      if (!a || !b || from === to) continue;
      const dx = b[0] - a[0];
      const dz = b[2] - a[2];
      const len = Math.sqrt(dx * dx + dz * dz);
      if (len < 0.5) continue;
      const w = (0.12 + 0.28 * Math.sqrt(units / max)) * widthScale;
      const nx = -dz / len;
      const nz = dx / len;
      const seg = Math.max(8, Math.round(len * 2));
      const base = pos.length / 3;
      const lift = 0.5 + len * 0.06;
      for (let i = 0; i <= seg; i++) {
        const t = i / seg;
        const x = a[0] + dx * t;
        const z = a[2] + dz * t;
        const y =
          Math.max(groundY(ctx.mirror, x, z), a[1] + (b[1] - a[1]) * t) + 0.15 + Math.sin(t * Math.PI) * lift;
        for (const s of [-1, 1]) {
          pos.push(x + nx * w * s, y, z + nz * w * s);
          along.push(t * len);
          side.push(s);
          weight.push(units / max);
        }
        if (i < seg) {
          const k = base + i * 2;
          idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
        }
      }
    }
    if (idx.length === 0) return;
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('along', new Float32BufferAttribute(along, 1));
    g.setAttribute('side', new Float32BufferAttribute(side, 1));
    g.setAttribute('weight', new Float32BufferAttribute(weight, 1));
    g.setIndex(idx);
    const mesh = add(g, material);
    mesh.renderOrder = 6;
  }

  // --- Town, one map and two inks ------------------------------------------------------------------

  function town(lens: 'hearth' | 'ledger'): void {
    if (!ctx) return;
    const strength = inkStrength(lens);
    const ink = townInk(ctx.mirror, flowsOf(ctx.mirror));
    const sheetGeo = townSheet(ctx.mirror, ink, strength);
    if (sheetGeo) add(sheetGeo);
    // The ochre routes: fine dashes along the roads, as quiet as the sage (not the Flows ribbons).
    const routes = townRoutes(ctx.mirror, routeEdges(ctx.mirror, ink.routes), strength);
    if (routes) add(routes);
    const glints = townGlints(ctx.mirror, ink);
    if (glints) add(glints, glintMaterial).renderOrder = 7;
  }

  function statusIcons(): void {
    if (!ctx || !status) return;
    status.begin(time);
    if (kind === 'status') {
      for (const b of ctx.mirror.buildings.values()) {
        const bits = shownStatusBits(kind, b.rt?.status ?? 0);
        if (!bits) continue;
        const shown = STATUS_PRIORITY.filter((i) => bits & STATUS_ORDER[i]!).slice(0, 2);
        const c = centerOf(b.id);
        if (!c) continue;
        const top = buildingGeometry(b.def).boundingBox?.max.y ?? 1;
        shown.forEach((icon, k) => {
          const off = (k - (shown.length - 1) / 2) * 0.62;
          status!.push(c[0] + off, c[1] + top + 0.25, c[2], icon, b.id + k);
        });
      }
    }
    status.end();
  }

  /** Whether a world point is inside the camera's frame (with a small margin). */
  function inFrame(x: number, y: number, z: number): boolean {
    if (!ctx) return true;
    pickMid.set(x, y, z).project(ctx.camera);
    return pickMid.z < 1 && Math.abs(pickMid.x) <= 1.05 && Math.abs(pickMid.y) <= 1.05;
  }

  /** The buildings' troubles changed: start or forget their clocks, and where each sign hangs. */
  function trackSigns(): void {
    if (!ctx) return;
    trackTroubles(since, ctx.mirror.buildings.values(), ctx.mirror.tick.value);
    for (const id of since.keys()) {
      if (fades.has(id)) continue;
      const b = ctx.mirror.buildings.get(id);
      const c = b && centerOf(id);
      if (!b || !c) continue;
      const top = buildingGeometry(b.def).boundingBox?.max.y ?? 1;
      fades.set(id, { icon: -1, alpha: 0, x: c[0], y: c[1] + top + 0.25, z: c[2], count: 1 });
    }
  }

  /**
   * The signs, once a frame while any is held or fading: each building's trouble that has lasted
   * shows its one most pressing sign, easing in and out. Returns whether anything is on show (the
   * frame must go on drawing for the bob and the fades).
   */
  function signFrame(dt: number): boolean {
    if (!ctx || !signs) return false;
    if (fades.size === 0) {
      if (drawnSigns.length === 0) return false;
      // The last sign left: clear the batch once.
      drawnSigns = [];
      signs.begin(time);
      signs.end();
      counts?.begin(time);
      counts?.end();
      shownCounts = 0;
      return true;
    }
    const env = ctx.env;
    const distance = env ? env.camera.position.distanceTo(env.focus) : 0;
    const far = signsVisibility({ distance, photo: false, teaBreak: false });
    const hush = quiet.photo || quiet.teaBreak;
    const tick = ctx.mirror.tick.value;
    let moving = false;
    // The troubles that have held, ranked and grouped; only the few the view's budget allows show.
    const marks: CalmMark[] = [];
    const wants = new Map<number, number>();
    for (const [id, f] of fades) {
      const held = since.get(id);
      const want = signIcon(held, tick);
      wants.set(id, want);
      if (want < 0) continue;
      const bit = STATUS_ORDER[want]!;
      marks.push({ id, x: f.x, z: f.z, tier: BLOCKING_ICONS.has(want) ? 0 : 1, since: held?.get(bit) ?? 0 });
    }
    const rests = hover && time - hover.at >= HOVER_DWELL ? hover : null;
    const groups = new Map<number, number[]>();
    const shown = calmMarks(
      marks,
      {
        distance,
        cx: env?.focus.x ?? 0,
        cz: env?.focus.z ?? 0,
        hover: rests,
        hoverId: rests?.sign ?? null,
        inSight: (m) => inFrame(m.x, fades.get(m.id)?.y ?? 0, m.z),
        showing: lastShown,
      },
      SIGN_LEAST,
      groups,
    );
    lastShown = new Set(shown.keys());
    signGroups = groups;
    drawnSigns = [];
    shownCounts = 0;
    const dim = 0.95 - 0.2 * (env?.night.value ?? 0);
    signs.begin(time);
    signs.setDim(dim);
    counts?.begin(time);
    counts?.setDim(dim);
    for (const [id, f] of fades) {
      const held = since.get(id);
      const want = wants.get(id) ?? -1;
      if (want >= 0) f.icon = want;
      const n = shown.get(id) ?? 0;
      // The count holds while its mark fades out, so the number never changes under a vanishing sign.
      if (n > 0) f.count = n;
      const before = f.alpha;
      f.alpha = stepFade(f.alpha, want >= 0 && n > 0 && !hush, dt);
      if (f.alpha !== before) moving = true;
      if (!held && f.alpha === 0) {
        fades.delete(id);
        continue;
      }
      const a = f.alpha * far;
      if (f.icon < 0 || a <= 0.01) continue;
      signs.push(f.x, f.y, f.z, f.icon, id * 1.7, a);
      if (f.count > 1) {
        counts?.push(f.x, f.y, f.z, countIcon(f.count), id * 1.7, a);
        if (a > 0.3) shownCounts++;
      }
      if (a > 0.3) drawnSigns.push({ id, x: f.x, y: f.y, z: f.z });
    }
    signs.end();
    counts?.end();
    // The bob keeps the frame drawing while a sign shows (when ambient motion is on); a fade does too,
    // and so does a pointer that has come to rest but not yet rested long enough.
    const dwelling = hover !== null && time - hover.at < HOVER_DWELL + 0.05;
    return moving || dwelling || (drawnSigns.length > 0 && (env?.motion ?? true));
  }

  // --- Zones and lots, traffic, land value, needs by tier -----------------------------------

  /** The bounding rect of tiles where `test` holds, or null. */
  function bounds(test: (i: number) => boolean): [number, number, number, number] | null {
    let x0 = MAP_SIZE;
    let z0 = MAP_SIZE;
    let x1 = -1;
    let z1 = -1;
    for (let i = 0; i < MAP_SIZE * MAP_SIZE; i++) {
      if (!test(i)) continue;
      const x = i % MAP_SIZE;
      const z = Math.floor(i / MAP_SIZE);
      if (x < x0) x0 = x;
      if (z < z0) z0 = z;
      if (x > x1) x1 = x;
      if (z > z1) z1 = z;
    }
    return x1 < 0 ? null : [x0, z0, x1 + 1, z1 + 1];
  }

  function zones(): void {
    if (!ctx) return;
    const m = ctx.mirror;
    const zl = m.layers.zone as Uint8Array;
    const box = bounds((i) => zl[i]! > 0);
    if (box) {
      const colors = new Map<number, Color | null>();
      const colorOf = (v: number): Color | null => {
        if (!colors.has(v)) colors.set(v, zoneColor(v));
        return colors.get(v)!;
      };
      put(
        drapeGrid(m, box[0], box[1], box[2], box[3], (x, z): Rgba => {
          // Average the zoned tiles round this corner, so tints meet softly at zone borders.
          let r = 0;
          let g = 0;
          let b = 0;
          let n = 0;
          for (const [dx, dz] of [
            [-1, -1],
            [0, -1],
            [-1, 0],
            [0, 0],
          ] as const) {
            const tx = x + dx;
            const tz = z + dz;
            if (tx < 0 || tz < 0 || tx >= MAP_SIZE || tz >= MAP_SIZE) continue;
            const c = colorOf(zl[tz * MAP_SIZE + tx]!);
            if (!c) continue;
            r += c.r;
            g += c.g;
            b += c.b;
            n++;
          }
          return n === 0 ? [0, 0, 0, 0] : [r / n, g / n, b / n, 0.14 + n * 0.07];
        }),
      );
    }
    // Lot outlines in a deeper shade of their zone: solid when built on, dashed while waiting.
    for (const lot of m.lots.values()) {
      const z = content.zoneById.get(lot.zone);
      const c = new Color(ZONE_TOKENS[z?.token ?? ''] ?? 0x9a9a92).multiplyScalar(0.62);
      put(
        drapeOutline(
          m,
          lot.x,
          lot.z,
          lot.x + lot.w,
          lot.z + lot.d,
          0.07,
          [c.r, c.g, c.b, 0.95],
          0.07,
          lot.buildingId ? 0 : 2,
        ),
      );
    }
  }

  function traffic(): void {
    if (!ctx) return;
    const m = ctx.mirror;
    const tl = m.layers.traffic as Uint8Array;
    const rl = m.layers.road as Uint8Array;
    const capacity = new Map(content.roads.map((r) => [r.layerValue, r.capacity ?? 0]));
    const tiles: { x: number; z: number; rgba: Rgba }[] = [];
    const c = new Color();
    for (let i = 0; i < MAP_SIZE * MAP_SIZE; i++) {
      const road = rl[i]!;
      if (!road) continue;
      const cap = capacity.get(road) ?? 0;
      const passes = tl[i]!;
      // Paths carry no carts: shown faintly, so the cart network stands out.
      if (cap <= 0) {
        if (passes === 0) continue;
      }
      const load = cap > 0 ? passes / cap : 0;
      ramp(Math.min(1, load * 0.75 + (passes > 0 ? 0.12 : 0)), c);
      tiles.push({
        x: i % MAP_SIZE,
        z: Math.floor(i / MAP_SIZE),
        rgba: [c.r, c.g, c.b, cap > 0 ? 0.78 : 0.4],
      });
    }
    if (tiles.length > 0) put(drapeTiles(m, tiles, 0.04));
  }

  function land(): void {
    if (!ctx) return;
    const m = ctx.mirror;
    const tiles: { x: number; z: number; rgba: Rgba }[] = [];
    const c = new Color();
    const inLot = new Set<number>();
    for (const lot of m.lots.values()) {
      ramp(lot.desirability / 100, c);
      for (let z = lot.z; z < lot.z + lot.d; z++)
        for (let x = lot.x; x < lot.x + lot.w; x++) {
          inLot.add(z * MAP_SIZE + x);
          tiles.push({ x, z, rgba: [c.r, c.g, c.b, 0.72] });
        }
      put(
        drapeOutline(
          m,
          lot.x,
          lot.z,
          lot.x + lot.w,
          lot.z + lot.d,
          0.05,
          [c.r * 0.6, c.g * 0.6, c.b * 0.6, 0.9],
          0.05,
        ),
      );
    }
    // Zoned land not cut into lots yet shows its charm, the main thing that will make it valuable.
    const zl = m.layers.zone as Uint8Array;
    for (let i = 0; i < MAP_SIZE * MAP_SIZE; i++) {
      if (!zl[i] || inLot.has(i)) continue;
      const x = i % MAP_SIZE;
      const z = Math.floor(i / MAP_SIZE);
      ramp(m.charm(x, z) / 100, c);
      tiles.push({ x, z, rgba: [c.r, c.g, c.b, 0.45] });
    }
    if (tiles.length > 0) put(drapeTiles(m, tiles, 0.0), true);
  }

  function needs(): void {
    if (!ctx) return;
    const m = ctx.mirror;
    const moods = new Map<number, { sum: number; n: number }>();
    for (const r of m.residents.values()) {
      if (!r.homeId) continue;
      const e = moods.get(r.homeId) ?? { sum: 0, n: 0 };
      e.sum += r.moodBand;
      e.n++;
      moods.set(r.homeId, e);
    }
    const tierOf = new Map<number, string>();
    for (const h of m.households.values()) if (h.homeId) tierOf.set(h.homeId, h.tier);
    const c = new Color();
    for (const b of m.buildings.values()) {
      const def = drawDef(b.def);
      if (!def?.housing && !def?.tags?.includes('home')) continue;
      const [w, d] = footprintSize(def, b.rot);
      const e = moods.get(b.id);
      const tier = tierOf.get(b.id);
      if (!e && !tier) {
        // Empty homes: a pale dashed outline just outside the walls.
        put(drapeOutline(m, b.x, b.z, b.x + w, b.z + d, 0.08, [0.9, 0.88, 0.82, 0.8], -0.3, 2));
        continue;
      }
      // Mood as a pool of color that spills a tile past the walls and fades, so it reads round the
      // house rather than hiding under it; the tier is a ring just outside the walls.
      ramp(e ? e.sum / e.n / 4 : 0.5, c);
      const x0 = b.x - 1;
      const z0 = b.z - 1;
      const x1 = b.x + w + 1;
      const z1 = b.z + d + 1;
      put(
        drapeGrid(
          m,
          x0,
          z0,
          x1,
          z1,
          (x, z): Rgba => {
            const edge = Math.min(x - x0, x1 - x, z - z0, z1 - z);
            return [c.r, c.g, c.b, edge <= 0 ? 0 : edge < 1 ? 0.32 : 0.62];
          },
          0.07,
          0.5,
        ),
      );
      const t = new Color(TIER_TONES[tier ?? 'settler'] ?? TIER_TONES.settler!);
      put(drapeOutline(m, b.x, b.z, b.x + w, b.z + d, 0.16, [t.r, t.g, t.b, 0.95], -0.32));
    }
  }

  /** Where a deposit lies, tinted in its own color, for placing the building that digs it. */
  function deposits(name: string): void {
    if (!ctx) return;
    const value = DEPOSIT_TINTS[name];
    if (!value) return;
    const m = ctx.mirror;
    const c = new Color(value.color);
    const tiles: { x: number; z: number; rgba: Rgba }[] = [];
    for (let z = 0; z < MAP_SIZE; z++) {
      for (let x = 0; x < MAP_SIZE; x++) {
        if (m.deposit(x, z) !== value.deposit || m.water(x, z)) continue;
        tiles.push({ x, z, rgba: [c.r, c.g, c.b, 0.62] });
      }
    }
    if (tiles.length) add(drapeTiles(m, tiles, 0.04));
  }

  /**
   * Playtest round three: the soil everywhere, for placing a farmhouse or a plot: deep green on
   * rich soil, pale sage on good, sandy on thin (slower), nothing where no field can go.
   */
  // --- Habitats, floodplain, threat and warmth ---------------------------------------------
  // Colorblind-safe (Okabe and Ito's palette): each habitat its own hue, never told apart by red and
  // green alone; threat and warmth are blue against orange.

  /** One wash per chunk: the strongest habitat (`habitats`) or one (`habitat:<id>`), by score. */
  function habitats(only: string | null): void {
    if (!ctx) return;
    const m = ctx.mirror;
    const want = only ? HABITAT_IDS.indexOf(only as (typeof HABITAT_IDS)[number]) : -1;
    // Before the first habitats pass (02:00) a valley has no scores: estimate them from the land
    // (water for wetland, trees for woodland, open grass for meadow) so the view is never blank.
    const scored: [number, number[]][] = [...m.habitats];
    if (scored.length === 0) {
      for (let c = 0; c < CHUNKS_PER_SIDE * CHUNKS_PER_SIDE; c++) {
        const x0 = (c % CHUNKS_PER_SIDE) * CHUNK_SIZE;
        const z0 = Math.floor(c / CHUNKS_PER_SIDE) * CHUNK_SIZE;
        let water = 0;
        let trees = 0;
        let grass = 0;
        for (let z = z0; z < z0 + CHUNK_SIZE; z++)
          for (let x = x0; x < x0 + CHUNK_SIZE; x++) {
            if (m.water(x, z)) water++;
            else if (m.tree(x, z)) trees++;
            else if (!m.occupant(x, z) && !m.road(x, z) && m.terrain(x, z) <= 2) grass++;
          }
        const n = CHUNK_SIZE * CHUNK_SIZE;
        const k = (v: number) => Math.min(255, Math.round((v / n) * 400));
        scored.push([c, [0, k(water), 0, k(trees), Math.round(k(grass) * 0.45), 0]]);
      }
    }
    // One color and alpha per chunk, drawn as one smooth sheet over the valley (one draw).
    const per = new Map<number, Rgba>();
    for (const [chunk, scores] of scored) {
      let h = want;
      if (h < 0) {
        h = 0;
        for (let i = 1; i < scores.length; i++) if ((scores[i] ?? 0) > (scores[h] ?? 0)) h = i;
      }
      const score = (scores[h] ?? 0) / 255;
      if (score < 0.04) continue;
      const c = new Color(HABITAT_COLORS[h] ?? 0x999999);
      per.set(chunk, [c.r, c.g, c.b, 0.1 + 0.18 * Math.min(1, score * 1.4)]);
    }
    if (per.size === 0) return;
    add(
      drapeGrid(m, 0, 0, MAP_SIZE - 1, MAP_SIZE - 1, (x, z) => {
        const cx = Math.min(CHUNKS_PER_SIDE - 1, Math.floor(x / CHUNK_SIZE));
        const cz = Math.min(CHUNKS_PER_SIDE - 1, Math.floor(z / CHUNK_SIZE));
        return per.get(cz * CHUNKS_PER_SIDE + cx) ?? [0, 0, 0, 0];
      }),
    );
  }

  /**
   * The floodplain in sky blue, deeper where a flood stands on it now. Green where the bank's
   * reeds, ponds, hedges and trees shelter its chunk in full (`mirror.shelter`), shading toward it.
   */
  function floodplain(): void {
    if (!ctx) return;
    const m = ctx.mirror;
    const flags = m.layers.flags;
    const tiles: { x: number; z: number; rgba: Rgba }[] = [];
    const flooding = !!m.weather.value?.events.some((e) => e.event === 'flood' && e.active);
    const shares = shelterShares(m.shelter.value);
    const tints = new Map<number, Rgba>();
    for (let z = 0; z < MAP_SIZE; z++)
      for (let x = 0; x < MAP_SIZE; x++) {
        if (!((flags[z * MAP_SIZE + x] ?? 0) & 1) || m.water(x, z)) continue;
        const share = shares.get(chunkOfTile(x, z)) ?? 0;
        let rgba = tints.get(share);
        if (!rgba) tints.set(share, (rgba = floodTint(share, flooding)));
        tiles.push({ x, z, rgba });
      }
    if (tiles.length) add(drapeTiles(m, tiles, 0.05));
  }

  /**
   * Threat: the Watch's reach in blue (watchtower ranges, and a few tiles about each member on
   * duty), the side the coming raid is expected from as an orange band along the valley's edge.
   * Under them a soft, pale blue wash where the town has eyes tonight (`mirror.watched`).
   */
  function threat(): void {
    if (!ctx) return;
    const m = ctx.mirror;
    const wash = watchedWash(m, m.watched.value?.flags);
    if (wash) add(wash);
    const blue = new Color(0x0072b2);
    const orange = new Color(0xe69f00);
    const disc = (cx: number, cz: number, r: number, a: number) => {
      add(
        drapeGrid(
          m,
          Math.floor(cx - r - 1),
          Math.floor(cz - r - 1),
          Math.ceil(cx + r + 1),
          Math.ceil(cz + r + 1),
          (x, z) => {
            const d = Math.sqrt((x - cx) ** 2 + (z - cz) ** 2);
            return [blue.r, blue.g, blue.b, d > r ? 0 : a * (0.6 + 0.4 * (d / r) ** 2)];
          },
        ),
      );
      add(drapeRing(m, cx, cz, r, 0.12, [blue.r, blue.g, blue.b, 0.85]));
    };
    for (const b of m.buildings.values()) {
      const range = content.buildingById.get(b.def)?.defense?.towerRange;
      if (!range) continue;
      const c = centerOf(b.id);
      if (c) disc(c[0], c[2], range, 0.22);
    }
    const L = m.agents.latest;
    for (let o = 0; o + AGENT_STRIDE <= L.length; o += AGENT_STRIDE)
      if (L[o + 7]! & AgentFlags.watch) disc(L[o + 1]!, L[o + 2]!, 3, 0.16);
    const side = m.threat.value?.side;
    if (side) {
      const deep = 14;
      const tiles: { x: number; z: number; rgba: Rgba }[] = [];
      for (let i = 0; i < MAP_SIZE; i++)
        for (let d = 0; d < deep; d++) {
          const [x, z] =
            side === 'n'
              ? [i, d]
              : side === 's'
                ? [i, MAP_SIZE - 1 - d]
                : side === 'w'
                  ? [d, i]
                  : [MAP_SIZE - 1 - d, i];
          tiles.push({ x, z, rgba: [orange.r, orange.g, orange.b, 0.38 * (1 - d / deep)] });
        }
      add(drapeTiles(m, tiles, 0.05));
    }
  }

  /** Smoke: where the works' smoke lies today in a gray-brown wash, and the wind's arrows. */
  function smoke(): void {
    if (!ctx) return;
    const m = ctx.mirror;
    const wind = m.weather.value?.wind ?? { dir: 0, strength: 0 };
    const works = smokingWorks(m.buildings.values());
    const wash = smokeWash(m, works, wind);
    if (wash) add(wash);
    // With no works smoking, one arrow at the town hall (or the middle of the map) still says which
    // way smoke would go.
    let hall: [number, number] = [MAP_SIZE / 2, MAP_SIZE / 2];
    for (const b of m.buildings.values())
      if (b.def === 'town-hall') {
        const def = content.buildingById.get(b.def);
        const [w, d] = def ? footprintSize(def, b.rot) : [1, 1];
        hall = [b.x + w / 2, b.z + d / 2];
        break;
      }
    add(smokeArrows(m, works, wind, hall));
  }

  /** The district wash: every district's tiles in its own tint (shown while the district brush is out). */
  function districts(): void {
    if (!ctx) return;
    const wash = districtWash(ctx.mirror, ctx.mirror.layers.district);
    if (wash) add(wash);
  }

  /** Warmth: homes with someone cold in blue, warm homes a faint orange. */
  function warmth(): void {
    if (!ctx) return;
    const m = ctx.mirror;
    const cold = new Set<number>();
    const L = m.agents.latest;
    for (let o = 0; o + AGENT_STRIDE <= L.length; o += AGENT_STRIDE) {
      if (!(L[o + 7]! & AgentFlags.cold)) continue;
      const home = m.residents.get(L[o]!)?.homeId;
      if (home) cold.add(home);
    }
    const blue = new Color(0x0072b2);
    const orange = new Color(0xe69f00);
    // A band just outside each home's walls (a wash under the house would hide beneath it).
    for (const b of m.buildings.values()) {
      const def = drawDef(b.def);
      if (!def?.housing && !def?.tags?.includes('home')) continue;
      const isCold = cold.has(b.id);
      const c = isCold ? blue : orange;
      const [w, d] = footprintSize(def, b.rot);
      put(
        drapeOutline(
          m,
          b.x,
          b.z,
          b.x + w,
          b.z + d,
          isCold ? 0.42 : 0.26,
          [c.r, c.g, c.b, isCold ? 0.85 : 0.6],
          -0.45,
        ),
      );
    }
  }

  function soil(): void {
    if (!ctx) return;
    const m = ctx.mirror;
    const rich = new Color(0x3f7a3a);
    const good = new Color(0x8fb879);
    const thin = new Color(0xd9b98a);
    const tiles: { x: number; z: number; rgba: Rgba }[] = [];
    for (let z = 0; z < MAP_SIZE; z++) {
      for (let x = 0; x < MAP_SIZE; x++) {
        if (m.water(x, z) || m.road(x, z) || m.occupant(x, z) || m.tree(x, z)) continue;
        const f = m.fertility(x, z);
        if (f < FIELD_MIN_FERTILITY) continue;
        const c = f >= 70 ? rich : f >= FIELD_GOOD_FERTILITY ? good : thin;
        tiles.push({ x, z, rgba: [c.r, c.g, c.b, 0.36] });
      }
    }
    if (tiles.length) add(drapeTiles(m, tiles, 0.04));
  }

  /**
   * Playtest round six: the Ledger's own look at the land, its default view. Rich soil a soft
   * green wash (good soil faint), clay and stone deposits in their colors: where things will grow
   * and what lies underfoot, light enough to build over.
   */
  function resources(): void {
    if (!ctx) return;
    const m = ctx.mirror;
    const rich = new Color(0x3f7a3a);
    const good = new Color(0x8fb879);
    const clay = new Color(DEPOSIT_TINTS.clay!.color);
    const stone = new Color(DEPOSIT_TINTS.stone!.color);
    const tiles: { x: number; z: number; rgba: Rgba }[] = [];
    for (let z = 0; z < MAP_SIZE; z++) {
      for (let x = 0; x < MAP_SIZE; x++) {
        if (m.water(x, z) || m.road(x, z) || m.occupant(x, z)) continue;
        const dep = m.deposit(x, z);
        if (dep === Deposit.clay) tiles.push({ x, z, rgba: [clay.r, clay.g, clay.b, 0.42] });
        else if (dep === Deposit.stone) tiles.push({ x, z, rgba: [stone.r, stone.g, stone.b, 0.42] });
        else if (!m.tree(x, z)) {
          const f = m.fertility(x, z);
          if (f >= 70) tiles.push({ x, z, rgba: [rich.r, rich.g, rich.b, 0.16] });
          else if (f >= FIELD_GOOD_FERTILITY + 15) tiles.push({ x, z, rgba: [good.r, good.g, good.b, 0.08] });
        }
      }
    }
    if (tiles.length) add(drapeTiles(m, tiles, 0.04));
  }

  function rebuild(): void {
    if (!ctx) return;
    clear();
    if (kind === 'charm' || kind?.startsWith('charm:')) {
      for (let i = 0; i < charmChunks.length; i++) dirtyCharm.add(i);
    } else if (kind === 'coverage') coverage();
    else if (kind === 'fields') fields();
    else if (kind === 'flows') flows();
    else if (townLens(kind)) town(townLens(kind)!);
    else if (kind === 'zones') merged(zones);
    else if (kind === 'traffic') merged(traffic);
    else if (kind === 'land') merged(land);
    else if (kind === 'needs') merged(needs);
    else if (kind?.startsWith('deposit:')) deposits(kind.slice('deposit:'.length));
    else if (kind === 'soil') soil();
    else if (kind === 'habitats' || kind?.startsWith('habitat:'))
      habitats(kind === 'habitats' ? null : kind.slice(8));
    else if (kind === 'floodplain') floodplain();
    else if (kind === 'threat') threat();
    else if (kind === 'smoke') smoke();
    else if (kind === 'districts') districts();
    else if (kind === 'warmth') merged(warmth);
    else if (kind === 'resources') resources();
    statusRebuild = true;
    ctx.invalidate();
  }

  // --- Highlight -------------------------------------------------------------------------------------

  function drawHighlight(): void {
    if (!ctx) return;
    if (highlightGroup) {
      for (const c of [...highlightGroup.children]) (c as Mesh).geometry.dispose();
      highlightGroup.removeFromParent();
      highlightGroup = null;
    }
    const area = highlightArea;
    if (!area) return;
    if (area.lit) {
      const lit = litGround(ctx.mirror, area);
      if (!lit) return;
      hlMaterial.opacity = 1;
      const g = new Group();
      add(lit.pool, hlMaterial, g);
      add(lit.line, hlMaterial, g);
      add(lit.line.clone(), behindMaterial, g).renderOrder = 6;
      ctx.scene.add(g);
      highlightGroup = g;
      ctx.invalidate();
      return;
    }
    const tone = TONES[area.tone ?? 'hearth'];
    // A place's outline is a quiet line; the other highlights hold a steady, middling strength.
    hlMaterial.opacity = 'tiles' in area && area.outline ? 1 : 0.62;
    const g = new Group();
    g.renderOrder = 5;
    const m = ctx.mirror;
    if ('tiles' in area && area.path) {
      const geo = threadPath(m, area.tiles);
      if (geo) add(geo, hlMaterial, g);
    } else if ('tiles' in area && area.outline) {
      const geo = tileOutline(m, area.tiles, tone);
      if (geo) add(geo, hlMaterial, g);
    } else if ('tiles' in area) {
      const set = new Set(area.tiles.map(([x, z]) => z * MAP_SIZE + x));
      let x0 = MAP_SIZE;
      let z0 = MAP_SIZE;
      let x1 = 0;
      let z1 = 0;
      for (const [x, z] of area.tiles) {
        x0 = Math.min(x0, x);
        z0 = Math.min(z0, z);
        x1 = Math.max(x1, x + 1);
        z1 = Math.max(z1, z + 1);
      }
      if (x1 > x0) {
        add(
          drapeGrid(
            m,
            x0,
            z0,
            x1,
            z1,
            (x, z) => {
              let n = 0;
              for (const [dx, dz] of [
                [-1, -1],
                [0, -1],
                [-1, 0],
                [0, 0],
              ] as const)
                if (set.has((z + dz) * MAP_SIZE + x + dx)) n++;
              return [tone.r, tone.g, tone.b, n === 0 ? 0 : 0.12 + n * 0.07];
            },
            0.06,
          ),
          hlMaterial,
          g,
        );
      }
    } else {
      const { x, z, radius } = area;
      const cx = x + 0.5;
      const cz = z + 0.5;
      add(
        drapeGrid(
          m,
          Math.floor(cx - radius - 1),
          Math.floor(cz - radius - 1),
          Math.ceil(cx + radius + 1),
          Math.ceil(cz + radius + 1),
          (px, pz) => {
            const d = Math.sqrt((px - cx) ** 2 + (pz - cz) ** 2) / radius;
            return [tone.r, tone.g, tone.b, d > 1 ? 0 : 0.05 + 0.17 * d * d * d];
          },
          0.06,
        ),
        hlMaterial,
        g,
      );
      add(drapeRing(m, cx, cz, radius, 0.08, [tone.r, tone.g, tone.b, 0.6], 0.08, 3), hlMaterial, g);
    }
    ctx.scene.add(g);
    highlightGroup = g;
    ctx.invalidate();
  }

  return {
    id: 'overlays',
    motion: 'moving',
    get kind() {
      return kind;
    },
    init(c) {
      ctx = c;
      c.scene.add(group);
      const atlas = iconAtlas(STATUS_ICONS);
      status = new IconSprites(c.scene, atlas, STATUS_ICONS.length, 0.62);
      status.setDim(0.95);
      signs = new IconSprites(c.scene, atlas, STATUS_ICONS.length, SIGN_SIZE, 64, {
        soft: true,
        bobAmp: SIGN_BOB.amp,
        bobSpeed: SIGN_BOB.speed,
      });
      counts = new IconSprites(
        c.scene,
        iconAtlas(COUNT_ICONS),
        COUNT_ICONS.length,
        SIGN_SIZE * COUNT_SCALE,
        16,
        {
          soft: true,
          bobAmp: SIGN_BOB.amp,
          bobSpeed: SIGN_BOB.speed,
        },
      );
      counts.mesh.renderOrder = 9;
      counts.mesh.userData.p6aCounts = true;
      trackSigns();
    },
    update(change) {
      // Before the early return: the always-shown marks (a home with no road) follow building
      // changes with no overlay out too, or they never appeared or cleared in the Hearth.
      if (change.buildings) {
        statusRebuild = true;
        trackSigns();
      }
      if (!kind) {
        if (highlightArea && (change.full || change.rects.has('height'))) drawHighlight();
        return;
      }
      if (kind === 'charm' || kind.startsWith('charm:')) {
        const layer = charmLayer();
        for (const r of change.rects.get(layer) ?? []) markCharm(r);
        for (const r of change.rects.get('height') ?? []) markCharm(r);
        if (change.full) rebuild();
      } else if (kind === 'resources') {
        // Playtest round six: a whole-map pass, so only when the ground under it changes (the
        // Ledger shows it by default, and buildings and residents update every turn).
        if (
          change.full ||
          change.rects.has('occupant') ||
          change.rects.has('road') ||
          change.rects.has('tree')
        )
          rebuild();
      } else if (townLens(kind)) {
        // Footfall arrives hourly (17:00 to 21:00); the rest rarely moves.
        if (
          change.full ||
          change.footfall ||
          change.places ||
          change.gaps ||
          change.buildings ||
          change.rects.has('flags') ||
          change.rects.has('road')
        )
          rebuild();
      } else if (
        change.full ||
        change.buildings ||
        change.residents ||
        change.rects.has('fieldOwner') ||
        // The village overlays follow zones, lots, traffic and households too.
        (change.village && (kind === 'zones' || kind === 'land')) ||
        (change.households && kind === 'needs') ||
        ((change.rects.has('zone') || change.rects.has('lot')) && (kind === 'zones' || kind === 'land')) ||
        ((change.rects.has('traffic') || change.rects.has('road')) && kind === 'traffic') ||
        // The watched wash follows watched.updated (hourly of an evening, through a raid, at dawn).
        (change.watched && kind === 'threat') ||
        // The Floodplain's green follows shelter.updated (checked on the hour).
        (change.shelter && kind === 'floodplain') ||
        // Smoke follows the works' smoke (building.updated, already above) and the day's wind.
        (change.seasons && kind === 'smoke') ||
        ((change.districts || change.rects.has('district')) && kind === 'districts')
      ) {
        rebuild();
      }
      if (highlightArea && (change.full || change.rects.has('height'))) drawHighlight();
    },
    frame(dt) {
      time += dt;
      let dirty = false;
      if (dirtyCharm.size > 0 && ctx) {
        // Spread the work over frames, nearest chunks to the camera first.
        const cam = ctx.camera.position;
        const order = [...dirtyCharm].sort((a, b) => {
          const da =
            ((a % CHUNKS_PER_SIDE) * CHUNK_SIZE - cam.x) ** 2 +
            (Math.floor(a / CHUNKS_PER_SIDE) * CHUNK_SIZE - cam.z) ** 2;
          const db =
            ((b % CHUNKS_PER_SIDE) * CHUNK_SIZE - cam.x) ** 2 +
            (Math.floor(b / CHUNKS_PER_SIDE) * CHUNK_SIZE - cam.z) ** 2;
          return da - db;
        });
        for (const i of order.slice(0, 12)) {
          dirtyCharm.delete(i);
          charmChunk(i);
        }
        dirty = true;
      }
      if (signFrame(dt)) dirty = true;
      if (statusRebuild || kind === 'status') {
        dirty = dirty || statusRebuild || kind === 'status';
        statusRebuild = false;
        statusIcons();
      }
      if (kind === 'flows') {
        (flowMaterial.uniforms.uTime as { value: number }).value = time;
        dirty = true;
      }
      // Nothing breathes. The glints and the highlight hold still (their opacities are set below).
      return dirty;
    },
    set(k) {
      if (k === kind) return;
      kind = k;
      rebuild();
    },
    setSiteMarkers() {
      // A site's waits are a lasting trouble like any other; the signs show them in every lens.
    },
    setSignsQuiet(reason, on) {
      const key = reason === 'photo' ? 'photo' : 'teaBreak';
      if (quiet[key] === on) return;
      quiet[key] = on;
      ctx?.invalidate();
    },
    pickSign(ndcX, ndcY, aspect) {
      const cam = ctx?.camera;
      if (!cam || drawnSigns.length === 0) return null;
      let best: number | null = null;
      let bestD = Infinity;
      for (const s of drawnSigns) {
        // The icon's middle sits half its size above its spot, and its size grows with distance as the shader's does.
        pickMid.set(s.x, s.y, s.z).applyMatrix4(cam.matrixWorldInverse);
        if (pickMid.z >= 0) continue;
        const size = SIGN_SIZE * Math.min(3, Math.max(1, -pickMid.z / 30));
        pickMid.y += size * 0.5;
        pickEdge.copy(pickMid);
        pickEdge.x += size * 0.5;
        pickMid.applyMatrix4(cam.projectionMatrix);
        pickEdge.applyMatrix4(cam.projectionMatrix);
        // Half-height units, so a circle stays round; a little generous, as a finger is.
        const r = Math.abs(pickEdge.x - pickMid.x) * aspect * 1.3;
        const dx = (ndcX - pickMid.x) * aspect;
        const dy = ndcY - pickMid.y;
        const d = dx * dx + dy * dy;
        if (d <= r * r && d < bestD) {
          bestD = d;
          best = s.id;
        }
      }
      return best;
    },
    signGroup(id) {
      // A group's lead stands for all of it; a member that shows on its own (an opened group) is itself.
      const g = signGroups.get(id);
      return g && g.length > 1 ? [...g] : [id];
    },
    setHover(spot, signId) {
      if (!spot) {
        if (hover) ctx?.invalidate();
        hover = null;
        return;
      }
      // A small drift keeps the rest's clock; a move to another area starts it again.
      const still = hover && (hover.x - spot.x) ** 2 + (hover.z - spot.z) ** 2 < 1.5 * 1.5;
      hover = { x: spot.x, z: spot.z, at: still ? hover!.at : time, sign: signId };
      if (fades.size > 0) ctx?.invalidate();
    },
    signsShown() {
      return { signs: drawnSigns.length, groups: shownCounts };
    },
    highlight(area) {
      highlightArea = area;
      drawHighlight();
    },
    dispose() {
      clear();
      group.removeFromParent();
      drawHighlight();
      status?.dispose();
      signs?.dispose();
      counts?.dispose();
      sheet.dispose();
      hlMaterial.dispose();
      behindMaterial.dispose();
      flowMaterial.dispose();
      glintMaterial.dispose();
    },
  };
}
