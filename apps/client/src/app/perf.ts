// Debug only (V1.0): the perf run behind `window.__qoti.perf()` and `apps/client/e2e/v1-perf.mjs`.
// For each quality preset it drives the camera along a fixed path for a while (a pan, an orbit, a
// zoom in and a zoom out, as keys and a trackpad would), then lets it rest while residents walk, and
// reports average and 95th percentile frame and GPU times for the moving and the idle part. Run it
// on a real laptop for timings; headless browsers draw in software, so only draws and triangles
// mean anything there.
//
// V2.0: Settings, Measure this laptop (`measureLaptop` below, `ui/panels/Measure.tsx`) runs it on
// every preset in the valley on screen, then in the village and town showcases, and puts the valley
// back as it was.
//
// V4.0: each row with a still-frame cache ends with a short still part, where every frame draws the
// still frame again: its cost is what each sample of V4A's refinement adds to a resting frame.
import { lastPatternMs } from '@qoti/art';
import type { PerfMachine } from '@qoti/protocol';
import { serialize, SIM_VERSION } from '@qoti/sim';
import { WebGLRenderTarget } from 'three';
import { villageShowcase } from '../render/showcase';
import { startSyntheticResidents } from '../render/synthetic';
import { townShowcase } from '../render/townShowcase';
import { QUALITY_PRESETS, type Quality } from '../render/quality';
import type { Renderer } from '../render/renderer';
import type { Mirror } from '../state/mirror';
import { SimHost } from '../worker/host';

export interface PerfOptions {
  /** Presets to run, in order (default: Low, Medium, High and Ultra). */
  presets?: Quality[];
  /** Seconds of camera movement and of rest per preset (default 10 each). */
  move?: number;
  rest?: number;
  /** A name for the table's scene column. */
  scene?: string;
  /** V2.0: seconds a preset settles before it is measured (default 1.5). */
  settle?: number;
  /** V2.0: stops the run at the next frame (it throws `PerfAborted`), the camera and preset back. */
  signal?: AbortSignal;
  /** V2.0: called as each preset starts, with its place in `presets`. */
  onPreset?: (quality: Quality, index: number) => void;
  /** V2.0: the hour the light was pinned to, written on each row (the table then has an Hour column). */
  hour?: number;
  /**
   * V4.0: seconds of the still part (default 3; 0 for none): every frame draws the still frame again,
   * on presets with the still-frame cache.
   */
  still?: number;
}

export interface PerfPart {
  frames: number;
  /** Time between animation frames, ms. */
  frameAvg: number;
  frameP95: number;
  /** GPU time per drawn frame, ms, where the browser has a GPU timer; else null. */
  gpuAvg: number | null;
  gpuP95: number | null;
  draws: number;
  triangles: number;
  /** V1D: drawn frames by mode, and sun shadow renders, in this part. V4: `sample` frames too. */
  modes: { moving: number; still: number; idle: number; sample: number };
  shadowRenders: number;
}

export interface PerfRow {
  scene: string;
  quality: Quality;
  /** V2.0: the hour the light was pinned to (Measure this laptop's day and night rows); absent when not pinned. */
  hour?: number;
  moving: PerfPart;
  idle: PerfPart;
  /**
   * V4.0: the still frame's own cost (the camera at rest, every frame drawing the still frame
   * again, the shadow map left alone); absent on Low, which has no still-frame cache.
   */
  still?: PerfPart;
}

export interface PerfResult {
  rows: PerfRow[];
  /** The rows as a Markdown table, for the wave notes and PRs. */
  table: string;
}

interface Sample {
  ms: number;
  draws: number;
  triangles: number;
}

/** V1D: counts what the renderer drew during a part (from its running counters). */
interface Tally {
  modes: { moving: number; still: number; idle: number; sample: number };
  shadowRenders: number;
}

/** V2.0: what a stopped run throws (Escape or Stop in Measure this laptop). */
export class PerfAborted extends Error {
  constructor() {
    super('Measuring stopped');
    this.name = 'PerfAborted';
  }
}

export const isPerfAborted = (e: unknown): e is PerfAborted => e instanceof PerfAborted;

/** The next animation frame's time; a stop rejects at once rather than waiting for a slow frame. */
const nextFrame = (signal?: AbortSignal): Promise<number> =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new PerfAborted());
      return;
    }
    const stop = (): void => {
      cancelAnimationFrame(id);
      reject(new PerfAborted());
    };
    const id = requestAnimationFrame((t) => {
      signal?.removeEventListener('abort', stop);
      resolve(t);
    });
    signal?.addEventListener('abort', stop, { once: true });
  });

function p95(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))]!;
}

function mean(values: number[]): number {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
}

function summarize(samples: Sample[], gpu: number[], tally: Tally): PerfPart {
  const ms = samples.map((s) => s.ms);
  return {
    ...tally,
    frames: samples.length,
    frameAvg: mean(ms),
    frameP95: p95(ms),
    gpuAvg: gpu.length ? mean(gpu) : null,
    gpuP95: gpu.length ? p95(gpu) : null,
    draws: Math.round(mean(samples.map((s) => s.draws))),
    triangles: Math.round(mean(samples.map((s) => s.triangles))),
  };
}

/** Runs `step` every animation frame for `seconds`, sampling frame times and the renderer's stats. */
async function phase(
  renderer: Renderer,
  seconds: number,
  skip: number,
  step: (t: number, dt: number) => void,
  signal?: AbortSignal,
): Promise<PerfPart> {
  const samples: Sample[] = [];
  const gpu: number[] = [];
  const timer = renderer.gpuTimer;
  const tally: Tally = { modes: { moving: 0, still: 0, idle: 0, sample: 0 }, shadowRenders: 0 };
  const start = await nextFrame(signal);
  let last = start;
  let seen = timer.total;
  let shadows = renderer.stats.shadowRenders;
  let drawn = renderer.stats.drawn;
  for (;;) {
    const now = await nextFrame(signal);
    const t = (now - start) / 1000;
    // V2.0: a measured part keeps at least one frame, even when a single frame outlasts it (a short
    // run in a software renderer); otherwise its row would read as zeros.
    if (t > seconds && (samples.length > 0 || skip >= seconds)) break;
    step(t, (now - last) / 1000);
    if (t >= skip) {
      const s = renderer.stats;
      samples.push({ ms: now - last, draws: s.drawCalls, triangles: s.triangles });
      const fresh = Math.min(timer.total - seen, timer.history.length);
      if (fresh > 0) gpu.push(...timer.history.slice(-fresh));
      if (s.drawn !== drawn) tally.modes[s.mode]++;
      tally.shadowRenders += s.shadowRenders - shadows;
    }
    drawn = renderer.stats.drawn;
    shadows = renderer.stats.shadowRenders;
    seen = timer.total;
    last = now;
  }
  return summarize(samples, gpu, tally);
}

const fmt = (v: number | null): string => (v === null ? 'n/a' : v.toFixed(1));
const pair = (a: number | null, b: number | null): string => `${fmt(a)} / ${fmt(b)}`;

/** "11:00", "22:00": the hour column's cell. */
export const hourText = (h: number): string =>
  `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;

/** V4.0: the still part's cell: its GPU ms (or frame ms where the browser has no GPU timer) and draws. */
function stillCell(p: PerfPart | undefined): string {
  if (!p || p.frames === 0) return 'n/a';
  const ms = p.gpuAvg !== null ? pair(p.gpuAvg, p.gpuP95) : `${pair(p.frameAvg, p.frameP95)} (frame)`;
  return `${ms}, ${p.draws}`;
}

/** V4: sample frames, once V4A's refinement draws any, follow the rest's idle count. */
const samplesText = (p: PerfPart): string => (p.modes.sample > 0 ? ` + ${p.modes.sample} samples` : '');

/**
 * The rows as a Markdown table. V2.0: when any row carries its hour (Measure this laptop's day and
 * night rows), an Hour column follows Preset; v1-perf and v2-perf rows carry none and keep V1's columns.
 * V4.0: when any row has a still part, a last column gives the still frame's GPU ms and draws.
 */
export function perfTable(rows: PerfRow[]): string {
  const hours = rows.some((r) => r.hour !== undefined);
  const stills = rows.some((r) => r.still !== undefined);
  const head = [
    `| Scene | Preset |${hours ? ' Hour |' : ''} Moving frame ms (avg / p95) | Moving GPU ms (avg / p95) | Idle frame ms (avg / p95) | Idle GPU ms (avg / p95) | Draws | Triangles | Rest: moving / still / idle frames, shadow renders |${stills ? ' Still frame GPU ms (avg / p95), draws |' : ''}`,
    `|---|---|${hours ? '---|' : ''}---|---|---|---|---|---|---|${stills ? '---|' : ''}`,
  ];
  return [
    ...head,
    ...rows.map(
      (r) =>
        `| ${r.scene} | ${r.quality} |${hours ? ` ${r.hour === undefined ? 'n/a' : hourText(r.hour)} |` : ''} ${pair(r.moving.frameAvg, r.moving.frameP95)} | ${pair(r.moving.gpuAvg, r.moving.gpuP95)} | ${pair(r.idle.frameAvg, r.idle.frameP95)} | ${pair(r.idle.gpuAvg, r.idle.gpuP95)} | ${r.moving.draws} | ${(r.moving.triangles / 1e6).toFixed(2)} M | ${r.idle.modes.moving} / ${r.idle.modes.still} / ${r.idle.modes.idle}${samplesText(r.idle)}, ${r.idle.shadowRenders} |${stills ? ` ${stillCell(r.still)} |` : ''}`,
    ),
  ].join('\n');
}

/**
 * The perf run: every preset in turn from the same view, a scripted camera path then a rest. Puts
 * the camera and the preset back as they were, and logs the table.
 */
export async function runPerf(renderer: Renderer, opts: PerfOptions = {}): Promise<PerfResult> {
  const presets = opts.presets ?? (['low', 'medium', 'high', 'ultra'] as Quality[]);
  const move = opts.move ?? 10;
  const rest = opts.rest ?? 10;
  const scene = opts.scene ?? 'current';
  const rig = renderer.rig;
  const home = rig.look;
  const before = renderer.qualityLevel;
  const goHome = (): void => {
    rig.focus(home.x, home.z, home.distance);
    rig.rotateBy(home.yaw - rig.look.yaw, 0);
    rig.snap();
    renderer.invalidate();
  };
  const settle = opts.settle ?? 1.5;
  const signal = opts.signal;
  const rows: PerfRow[] = [];
  try {
    for (const [index, quality] of presets.entries()) {
      opts.onPreset?.(quality, index);
      renderer.setQuality(quality);
      goHome();
      // Let the preset settle (targets, shadow maps, levels of detail) before measuring.
      await phase(renderer, settle, 99, () => {}, signal);
      const quarter = move / 4;
      const moving = await phase(
        renderer,
        move,
        0,
        (t, dt) => {
          if (t < quarter) rig.focus(home.x + (t / quarter) * 30, home.z + (t / quarter) * 12);
          else if (t < quarter * 2) rig.rotateBy(1.6 * dt, 0);
          else if (t < quarter * 3) rig.zoomBy(Math.exp(-1.6 * dt));
          else rig.zoomBy(Math.exp(1.8 * dt));
        },
        signal,
      );
      // The camera glides a moment after the last input; V1D: it is snapped to its goal, so the
      // idle part is a rest on any machine (in a software renderer the glide outlasts the rest,
      // since it advances at most 0.1 s a frame and a frame takes seconds).
      rig.snap();
      renderer.invalidate();
      const idle = await phase(renderer, rest, Math.min(1.5, rest / 2), () => {}, signal);
      // V4.0: the still frame's own cost, from the scene's own view (the path may end far off: in
      // a software renderer its zoom, scaled by frame time, reaches the map). Every frame drops the
      // still frame with a shadowless static change (the shadow map stays), so each one draws it
      // again: what a refinement sample adds to a resting frame.
      const stillFor = opts.still ?? 3;
      const hasStill = stillFor > 0 && QUALITY_PRESETS[quality].stillCache;
      if (hasStill) {
        goHome();
        // Rested before it starts (the jump home is a moving frame, seconds long in software).
        await phase(renderer, 0.4, 99, () => {}, signal);
      }
      const still = hasStill
        ? await phase(
            renderer,
            stillFor,
            Math.min(0.5, stillFor / 3),
            () => renderer.invalidateStatic('measure', true),
            signal,
          )
        : undefined;
      rows.push({
        scene,
        quality,
        ...(opts.hour !== undefined && { hour: opts.hour }),
        moving,
        idle,
        ...(still && { still }),
      });
      goHome();
    }
  } finally {
    // V2.0: a stopped run leaves the view and the preset as it found them, too.
    goHome();
    renderer.setQuality(before);
  }
  const table = perfTable(rows);
  console.log(table);
  return { rows, table };
}

/**
 * Triangles each render layer draws from the current camera (the camera pass only, no shadows or
 * post), by drawing each layer's root alone into a small off-screen target. For the before and
 * after numbers per track (trees for V1C, buildings for V1B); a render per layer, so it is slow in
 * a software renderer. With `draws`, the draw calls of each layer instead of its triangles.
 */
export function layerTriangles(renderer: Renderer, draws = false): Record<string, number> {
  const { three, scene, camera } = renderer;
  const roots = scene.children.filter((c) => c.name.startsWith('layer:'));
  const shown = roots.map((r) => r.visible);
  const autoShadow = three.shadowMap.autoUpdate;
  const autoReset = three.info.autoReset;
  const before = three.getRenderTarget();
  const target = new WebGLRenderTarget(64, 64);
  three.shadowMap.autoUpdate = false;
  three.info.autoReset = false;
  three.setRenderTarget(target);
  const out: Record<string, number> = {};
  try {
    for (const root of roots) {
      roots.forEach((r) => (r.visible = r === root));
      three.info.reset();
      three.render(scene, camera);
      // P8G: `draws` reads the draw calls of the layer instead (the cost of a batch per look).
      out[root.name.slice('layer:'.length)] = draws ? three.info.render.calls : three.info.render.triangles;
    }
  } finally {
    roots.forEach((r, i) => (r.visible = shown[i]!));
    three.setRenderTarget(before);
    three.shadowMap.autoUpdate = autoShadow;
    three.info.autoReset = autoReset;
    target.dispose();
    renderer.invalidate();
  }
  return out;
}

// --- V2.0: Measure this laptop ----------------------------------------------------------------

/** The build a run was taken on: the sim's version (as the debug overlay shows it), and dev or not. */
export const BUILD_ID = `${SIM_VERSION}${import.meta.env.DEV ? '-dev' : ''}`;

export const MEASURE_PRESETS: readonly Quality[] = ['low', 'medium', 'high', 'ultra'];

/** The valley on screen, then V1's two showcase scenes (`v1-perf.mjs`: village and town). */
export type MeasureScene = 'valley' | 'village' | 'town';
export const MEASURE_SCENES: readonly MeasureScene[] = ['valley', 'village', 'town'];

/** Every run takes the light at the same hours, so tables from two laptops compare: 11:00 by day... */
export const MEASURE_HOUR = 11;
/**
 * ...and 22:00 at night (V2's acceptance: a night moving frame on Medium costs no more GPU time
 * than before V2; the light map's budget is a night one). Night runs Medium and High only, so a whole
 * run stays near seven minutes.
 */
export const MEASURE_NIGHT_HOUR = 22;
export const MEASURE_NIGHT_PRESETS: readonly Quality[] = ['medium', 'high'];

/** What a run needs from the session (the Session itself, in the game). */
export interface MeasureHost {
  readonly mirror: Mirror;
  readonly renderer: Renderer | null;
  /** Live turns wait instead of reaching the sim, so the Mirror can hold a stand-in scene. */
  holdTurns(): void;
  /** The Mirror back exactly as the sim has it, then any held turns through. */
  reloadMirror(): Promise<void>;
}

export interface MeasureProgress {
  stage: 'loading' | 'measuring' | 'restoring';
  scene: MeasureScene;
  quality: Quality | null;
  /** The hour the light is pinned to for this row (MEASURE_HOUR or MEASURE_NIGHT_HOUR) while measuring. */
  hour?: number;
  /** Rows started so far (1 to `total` while measuring), and how many there are. */
  step: number;
  total: number;
}

export interface MeasureOptions {
  /** Seconds of movement, rest and settling per preset (default 10, 10 and 1.5). */
  move?: number;
  rest?: number;
  settle?: number;
  /** V4.0: seconds of the still part per row with a still-frame cache (default 3). */
  still?: number;
  /** Most seconds to wait for a showcase to stream in before measuring it (default 20). */
  settleMax?: number;
  presets?: readonly Quality[];
  /** Presets measured again at night (MEASURE_NIGHT_HOUR) in each scene; [] for none. */
  nightPresets?: readonly Quality[];
  scenes?: readonly MeasureScene[];
  signal?: AbortSignal;
  onProgress?: (p: MeasureProgress) => void;
}

/** What the Mirror holds, for checking the valley came back as it was. */
export interface MirrorCounts {
  buildings: number;
  decor: number;
  residents: number;
  roads: number;
  trees: number;
}

export interface MeasureResult extends PerfResult {
  /** The Mirror before the showcases and after the reload (null when no showcase ran). */
  restored: { before: MirrorCounts; after: MirrorCounts; same: boolean } | null;
}

export function mirrorCounts(m: Mirror): MirrorCounts {
  return {
    buildings: m.buildings.size,
    decor: m.decor.size,
    residents: m.residents.size,
    roads: m.roadCount(),
    trees: m.treeCount(),
  };
}

export function sameCounts(a: MirrorCounts, b: MirrorCounts): boolean {
  return (
    a.buildings === b.buildings &&
    a.decor === b.decor &&
    a.residents === b.residents &&
    a.roads === b.roads &&
    a.trees === b.trees
  );
}

/** About how long a run takes, in seconds: each row settles, moves and rests; showcases load. */
export function measureSeconds(
  opts: Pick<
    MeasureOptions,
    'move' | 'rest' | 'settle' | 'settleMax' | 'still' | 'presets' | 'nightPresets' | 'scenes'
  > = {},
): number {
  const row = (opts.settle ?? 1.5) + (opts.move ?? 10) + (opts.rest ?? 10) + (opts.still ?? 3) + 1;
  const load = Math.min(opts.settleMax ?? 20, 12) + 3;
  const scenes = opts.scenes ?? MEASURE_SCENES;
  const showcases = scenes.filter((x) => x !== 'valley').length;
  return measureRowCount(opts.presets, opts.nightPresets, scenes) * row + showcases * load;
}

/**
 * The e2e's way to shorten a run (needs `?debug`). `measure=quick`: every row, a second of movement
 * and of rest. `measure=smoke`: the same short durations, but Medium only, by day and at night, in
 * each of the three scenes (6 rows instead of 18). No parameter: the full run, for players.
 */
export function measureOptionsFromQuery(search: string): MeasureOptions | null {
  try {
    const q = new URLSearchParams(search);
    if (!q.has('debug')) return null;
    const mode = q.get('measure');
    if (mode !== 'quick' && mode !== 'smoke') return null;
    const quick: MeasureOptions = { move: 1, rest: 1, settle: 0.5, settleMax: 4, still: 0.5 };
    return mode === 'smoke' ? { ...quick, presets: ['medium'], nightPresets: ['medium'] } : quick;
  } catch {
    return null;
  }
}

/** Rows in a whole run: every preset by day and the night presets at night, in each scene. */
export function measureRowCount(
  presets: readonly Quality[] = MEASURE_PRESETS,
  night: readonly Quality[] = MEASURE_NIGHT_PRESETS,
  scenes: readonly MeasureScene[] = MEASURE_SCENES,
): number {
  return scenes.length * (presets.length + night.length);
}

/** The browser, screen, GPU and build, for the stored run and the copied table. */
export function perfMachine(renderer: Renderer | null): PerfMachine {
  let gpu: string | null = null;
  try {
    const gl = renderer?.three.getContext();
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    if (gl && info) gpu = String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) || null;
  } catch {
    // Some browsers keep it to themselves; the run is still worth keeping.
  }
  return {
    browser: navigator.userAgent,
    screen: [screen.width, screen.height],
    pixelRatio: devicePixelRatio,
    gpu,
    build: BUILD_ID,
  };
}

/**
 * V2X: the pattern array's time at load on this laptop (`lastPatternMs`, budget 150 ms with V2's
 * surfaces and rooms), so the copied table carries it; nothing when this page made none.
 */
function patternLine(): string {
  const ms = lastPatternMs();
  return ms > 0 ? `, pattern array ${ms.toFixed(0)} ms at load` : '';
}

/** The table as the panel copies it: a line on the machine, the browser, then the Markdown table. */
export function measureMarkdown(table: string, machine: PerfMachine): string {
  const [w, h] = machine.screen;
  return [
    `Measure this laptop: ${machine.gpu ?? 'GPU not named by the browser'}, screen ${w} x ${h} at ${machine.pixelRatio}x, build ${machine.build}, light at ${hourText(MEASURE_HOUR)} (day rows) and ${hourText(MEASURE_NIGHT_HOUR)} (night rows, the Hour column)${patternLine()}.`,
    `Browser: ${machine.browser}`,
    '',
    table,
  ].join('\n');
}

/** The hour the light is pinned to (`?debug&hour=` or `__qoti.setHour`), or null. */
function pinnedHour(renderer: Renderer): number | null {
  return (renderer as unknown as { hourOverride?: number | null }).hourOverride ?? null;
}

/** Waits until the view has streamed in (no static layer changed over three looks), or `max` s. */
async function settleView(renderer: Renderer, max: number, signal?: AbortSignal): Promise<void> {
  const start = await nextFrame(signal);
  const revs: number[] = [];
  for (;;) {
    let now = start;
    for (let i = 0; i < 3; i++) now = await nextFrame(signal);
    revs.push(renderer.staticRevision);
    const last = revs.slice(-3);
    const waited = (now - start) / 1000;
    if (waited >= max) return;
    if (waited >= 1 && last.length === 3 && last[0] === last[2]) return;
  }
}

interface StandIn {
  center: [number, number];
  distance: number;
  stop: () => void;
}

/**
 * A showcase in this client's Mirror only, on the village fixture's ground (the flat test world
 * V1's showcases were written for), so its rows mean the same on every valley and match
 * `v1-perf.mjs`. The fixture runs in a sim worker of its own, so its residents walk as they do there.
 */
async function showcase(mirror: Mirror, scene: 'village' | 'town'): Promise<StandIn> {
  const { villageFixture } = await import('../../../../packages/sim/test/fixtures/village');
  const host = new SimHost();
  let timer: ReturnType<typeof setInterval> | 0 = 0;
  const stops: (() => void)[] = [];
  const stop = (): void => {
    if (timer) clearInterval(timer);
    timer = 0;
    for (const s of stops.reverse()) s();
    stops.length = 0;
    host.onUpdate = null;
    host.onAgents = null;
    host.terminate();
  };
  try {
    const view = await host.init({ kind: 'snapshot', data: serialize(villageFixture().state) });
    mirror.load(view);
    host.onUpdate = (u) => mirror.apply(u);
    host.onAgents = (t, data) => mirror.applyAgents(t, data, performance.now());
    let t = view.lastTurn;
    timer = setInterval(() => host.turns([{ t: ++t, cmds: [] }]), 100);
    if (scene === 'village') {
      stops.push(villageShowcase(mirror, { dense: true }).stop);
      return { center: [64, 60], distance: 70, stop };
    }
    const r = townShowcase(mirror);
    const [x0, z0, x1, z1] = r.rect;
    stops.push(
      startSyntheticResidents(mirror, 2000, {
        center: [r.center[0], (z0 + z1) / 2],
        radius: Math.max(x1 - x0, z1 - z0) / 2,
      }),
    );
    return { center: r.center, distance: 90, stop };
  } catch (e) {
    stop();
    throw e;
  }
}

/**
 * Measure this laptop: `runPerf` on every preset in the valley on screen, then in the village and
 * town showcases, then the valley back as it was. The showcases live in this client's Mirror only:
 * live turns wait meanwhile (`holdTurns`) and the Mirror is reloaded from the sim worker at the end
 * (`reloadMirror`), so the sim never sees any of it. The camera, the preset and the hour pin go back
 * too, also when the run is stopped (it then throws `PerfAborted`).
 */
export async function measureLaptop(host: MeasureHost, opts: MeasureOptions = {}): Promise<MeasureResult> {
  const renderer = host.renderer;
  if (!renderer) throw new Error('No valley on screen to measure');
  const mirror = host.mirror;
  const presets = [...(opts.presets ?? MEASURE_PRESETS)];
  const night = [...(opts.nightPresets ?? MEASURE_NIGHT_PRESETS)];
  const scenes = opts.scenes ?? MEASURE_SCENES;
  const perScene = presets.length + night.length;
  const total = measureRowCount(presets, night, scenes);
  const { signal, onProgress } = opts;
  const rig = renderer.rig;
  const look = rig.look;
  const quality = renderer.qualityLevel;
  const hour = pinnedHour(renderer);
  // The showcases wrap the Mirror's agent feed; whatever it was goes back at the end.
  const feed = Object.getOwnPropertyDescriptor(mirror, 'applyAgents');
  const rows: PerfRow[] = [];
  let before: MirrorCounts | null = null;
  let after: MirrorCounts | null = null;
  let stand: StandIn | null = null;
  renderer.setDebugHour(MEASURE_HOUR);
  try {
    for (const [si, scene] of scenes.entries()) {
      if (signal?.aborted) throw new PerfAborted();
      if (scene !== 'valley') {
        onProgress?.({ stage: 'loading', scene, quality: null, step: si * perScene, total });
        if (!before) {
          before = mirrorCounts(mirror);
          host.holdTurns();
        }
        stand?.stop();
        stand = null;
        stand = await showcase(mirror, scene);
        if (signal?.aborted) throw new PerfAborted();
        rig.focus(stand.center[0] + 0.5, stand.center[1] + 0.5, stand.distance);
        // The default view's turn, so two laptops look down the same streets.
        rig.rotateBy(0.5 - rig.look.yaw, 0);
        rig.snap();
        renderer.invalidate();
        await settleView(renderer, opts.settleMax ?? 20, signal);
      }
      // By day on every preset, then at night on the night presets, from the same view.
      for (const [pass, list, at] of [
        [0, presets, MEASURE_HOUR],
        [presets.length, night, MEASURE_NIGHT_HOUR],
      ] as const) {
        if (list.length === 0) continue;
        renderer.setDebugHour(at);
        const r = await runPerf(renderer, {
          scene,
          presets: [...list],
          hour: at,
          ...(opts.move !== undefined && { move: opts.move }),
          ...(opts.rest !== undefined && { rest: opts.rest }),
          ...(opts.settle !== undefined && { settle: opts.settle }),
          ...(opts.still !== undefined && { still: opts.still }),
          ...(signal && { signal }),
          onPreset: (q, i) =>
            onProgress?.({
              stage: 'measuring',
              scene,
              quality: q,
              hour: at,
              step: si * perScene + pass + i + 1,
              total,
            }),
        });
        rows.push(...r.rows);
      }
    }
  } finally {
    onProgress?.({ stage: 'restoring', scene: 'valley', quality: null, step: rows.length, total });
    stand?.stop();
    if (feed) Object.defineProperty(mirror, 'applyAgents', feed);
    else delete (mirror as { applyAgents?: unknown }).applyAgents;
    try {
      if (before) {
        await host.reloadMirror();
        after = mirrorCounts(mirror);
      }
    } finally {
      rig.focus(look.x, look.z, look.distance);
      rig.rotateBy(look.yaw - rig.look.yaw, 0);
      rig.snap();
      renderer.setQuality(quality);
      renderer.setDebugHour(hour);
      renderer.invalidate();
    }
  }
  return {
    rows,
    table: perfTable(rows),
    restored: before && after ? { before, after, same: sameCounts(before, after) } : null,
  };
}
