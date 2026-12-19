// What a valley keeps for its builders, beside the perf runs and like them never in sim state
// (docs/spec/21-networking-and-saves.md, Reports): crash reports, notes to the builders and frame
// times from ordinary play. One route, shared by the Worker's ValleyRoom and the dev relay (a solo
// valley keeps its reports on the device with the same trimming, `trimReports`):
//   PUT /api/valleys/<id>/reports/<kind>  body: that kind's input as JSON, at most MAX_REPORT_CHARS[kind]
//   GET /api/valleys/<id>/reports         every kind, oldest first: { reports: StoredReport[] }
//   GET /api/valleys/<id>/reports/<kind>  one kind
// Every call needs a seat token in `Authorization: Bearer <token>`; the seat and the time come from
// the server, never the body. A valley keeps the last REPORTS_KEPT[kind] of each kind.
import { seatOf } from './images';
import type { PerfRequest, PerfResponse } from './perf';
import type { StoredMeta } from './storage';

export const REPORT_ROUTE = /^\/api\/valleys\/([0-9a-f]{32})\/reports(?:\/(crash|note|frames))?$/;

export const REPORT_KINDS = ['crash', 'note', 'frames'] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];

/** How many of each kind a valley keeps, the newest. */
export const REPORTS_KEPT: Readonly<Record<ReportKind, number>> = { crash: 20, note: 30, frames: 60 };

/** A note's picture: a JPEG as a data URL, about 1280 pixels wide at most. */
export const MAX_NOTE_PICTURE_CHARS = 320 * 1024;

/** The longest body each kind may send. */
export const MAX_REPORT_CHARS: Readonly<Record<ReportKind, number>> = {
  crash: 24 * 1024,
  note: MAX_NOTE_PICTURE_CHARS + 8 * 1024,
  frames: 16 * 1024,
};

/** Text caps, applied on the way in (longer text is cut, not refused). */
export const REPORT_TEXT_CAPS = { message: 500, stack: 8000, note: 600, browser: 300, gpu: 200 } as const;

/** Where a report was made: the build, and where the valley was when it was made. */
export interface ReportContext {
  /** The client's build id (`BUILD_ID`: the sim version, `-dev` in development). */
  build: string;
  simVersion: string;
  /** The last turn this client applied, and the sim tick it reached. */
  turn: number;
  tick: number;
  /** The last state hash this client checked and the turn it was taken at, or null before the first. */
  hash: { t: number; h: string } | null;
  /** `navigator.userAgent`. */
  browser: string;
}

/** Where a crash surfaced. */
export type CrashWhere = 'interface' | 'window' | 'promise' | 'worker';

export interface CrashReportInput extends ReportContext {
  where: CrashWhere;
  message: string;
  stack: string;
}

/** The camera as `__qoti.view` takes it, so a note's view can be put back. */
export interface ReportCamera {
  x: number;
  z: number;
  distance: number;
  yaw: number;
  pitch: number;
}

export interface BuilderNoteInput extends ReportContext {
  /** What the player wrote, one line. */
  text: string;
  camera: ReportCamera | null;
  /** The lens and the preset on screen. */
  lens: string | null;
  quality: string;
  /** What the screen showed, as a JPEG data URL, or null when it could not be taken. */
  picture: string | null;
}

/**
 * Frame times in buckets: the upper bounds in milliseconds, then one more bucket for anything
 * slower. 17 is a 60 Hz frame, 33 a 30 Hz one.
 */
export const FRAME_BUCKETS_MS = [8, 12, 17, 20, 25, 33, 50, 67, 100] as const;

/** One state's frames: how many, and how many fell in each bucket (FRAME_BUCKETS_MS.length + 1). */
export interface FrameStateSample {
  frames: number;
  buckets: number[];
}

/** The scene states a frame is counted under (the renderer's frame modes, folded to three). */
export const FRAME_STATES = ['moving', 'still', 'idle'] as const;
export type FrameState = (typeof FRAME_STATES)[number];

export interface FrameSampleInput {
  build: string;
  gpu: string | null;
  pixelRatio: number;
  screen: [number, number];
  /** The preset the frames were drawn on (a preset change starts a new sample). */
  quality: string;
  /** Seconds of play the sample covers. */
  seconds: number;
  states: Record<FrameState, FrameStateSample>;
}

interface Stamp {
  seat: number;
  /** Wall-clock ms when stored. */
  created: number;
}

/** A report as a client sends it, with its kind. */
export type ReportInput =
  | ({ kind: 'crash' } & CrashReportInput)
  | ({ kind: 'note' } & BuilderNoteInput)
  | ({ kind: 'frames' } & FrameSampleInput);

/** A kept report: the input, stamped by the server with the seat and the time. */
export type StoredReport = ReportInput & Stamp;

/** Where a valley keeps its reports: Durable Object storage, the dev relay's file, the device. */
export interface ReportStorage {
  /** Keeps a report and drops the oldest of its kind past `keep`. */
  addReport(report: StoredReport, keep: number): Promise<void>;
  /** Every kept report, oldest first. */
  listReports(): Promise<StoredReport[]>;
}

/** Keeps the newest `REPORTS_KEPT[kind]` of each kind, in the order they came. */
export function trimReports(reports: readonly StoredReport[], kept = REPORTS_KEPT): StoredReport[] {
  const n = new Map<ReportKind, number>();
  const out: StoredReport[] = [];
  for (let i = reports.length - 1; i >= 0; i--) {
    const r = reports[i]!;
    const seen = n.get(r.kind) ?? 0;
    if (seen >= kept[r.kind]) continue;
    n.set(r.kind, seen + 1);
    out.push(r);
  }
  return out.reverse();
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const cut = (s: string, n: number): string => (s.length > n ? s.slice(0, n) : s);

function isContext(o: Record<string, unknown>): boolean {
  const h = o.hash as Record<string, unknown> | null | undefined;
  return (
    isStr(o.build) &&
    isStr(o.simVersion) &&
    isNum(o.turn) &&
    isNum(o.tick) &&
    isStr(o.browser) &&
    (h === null || (!!h && typeof h === 'object' && isNum(h.t) && isStr(h.h)))
  );
}

function context(o: ReportContext): ReportContext {
  return {
    build: cut(o.build, 80),
    simVersion: cut(o.simVersion, 80),
    turn: o.turn,
    tick: o.tick,
    hash: o.hash ? { t: o.hash.t, h: cut(o.hash.h, 80) } : null,
    browser: cut(o.browser, REPORT_TEXT_CAPS.browser),
  };
}

const WHERE: readonly string[] = ['interface', 'window', 'promise', 'worker'];

function isCamera(v: unknown): v is ReportCamera {
  if (!v || typeof v !== 'object') return false;
  const c = v as Record<string, unknown>;
  return isNum(c.x) && isNum(c.z) && isNum(c.distance) && isNum(c.yaw) && isNum(c.pitch);
}

function isStateSample(v: unknown): v is FrameStateSample {
  if (!v || typeof v !== 'object') return false;
  const s = v as Record<string, unknown>;
  return (
    isNum(s.frames) &&
    s.frames >= 0 &&
    Array.isArray(s.buckets) &&
    s.buckets.length === FRAME_BUCKETS_MS.length + 1 &&
    s.buckets.every((b) => isNum(b) && b >= 0)
  );
}

/**
 * Checks what a client sent and keeps only the known fields, with long text cut to its cap; null
 * when it is not that kind of report.
 */
export function parseReport(kind: ReportKind, v: unknown): ReportInput | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (kind === 'frames') {
    const st = o.states as Record<string, unknown> | undefined;
    if (
      !isStr(o.build) ||
      !(o.gpu === null || isStr(o.gpu)) ||
      !isNum(o.pixelRatio) ||
      !Array.isArray(o.screen) ||
      o.screen.length !== 2 ||
      !o.screen.every(isNum) ||
      !isStr(o.quality) ||
      !isNum(o.seconds) ||
      !st ||
      typeof st !== 'object' ||
      !FRAME_STATES.every((k) => isStateSample(st[k]))
    )
      return null;
    const f = o as unknown as FrameSampleInput;
    return {
      kind,
      build: cut(f.build, 80),
      gpu: f.gpu === null ? null : cut(f.gpu, REPORT_TEXT_CAPS.gpu),
      pixelRatio: f.pixelRatio,
      screen: [f.screen[0], f.screen[1]],
      quality: cut(f.quality, 20),
      seconds: f.seconds,
      states: {
        moving: { frames: f.states.moving.frames, buckets: [...f.states.moving.buckets] },
        still: { frames: f.states.still.frames, buckets: [...f.states.still.buckets] },
        idle: { frames: f.states.idle.frames, buckets: [...f.states.idle.buckets] },
      },
    };
  }
  if (!isContext(o)) return null;
  if (kind === 'crash') {
    if (!isStr(o.where) || !WHERE.includes(o.where) || !isStr(o.message) || !isStr(o.stack)) return null;
    return {
      kind,
      ...context(o as unknown as ReportContext),
      where: o.where as CrashWhere,
      message: cut(o.message, REPORT_TEXT_CAPS.message),
      stack: cut(o.stack, REPORT_TEXT_CAPS.stack),
    };
  }
  const text = isStr(o.text) ? o.text.trim() : '';
  const picture = o.picture;
  if (
    !text ||
    !(o.camera === null || isCamera(o.camera)) ||
    !(o.lens === null || isStr(o.lens)) ||
    !isStr(o.quality) ||
    !(picture === null || (isStr(picture) && picture.startsWith('data:image/')))
  )
    return null;
  if (isStr(picture) && picture.length > MAX_NOTE_PICTURE_CHARS) return null;
  const cam = o.camera as ReportCamera | null;
  return {
    kind,
    ...context(o as unknown as ReportContext),
    text: cut(text, REPORT_TEXT_CAPS.note),
    camera: cam && { x: cam.x, z: cam.z, distance: cam.distance, yaw: cam.yaw, pitch: cam.pitch },
    lens: o.lens === null ? null : cut(o.lens as string, 20),
    quality: cut(o.quality, 20),
    picture: picture as string | null,
  };
}

/** The reports route, the same for the Worker and the dev relay. `kind` is the route's last part. */
export async function handleReport(
  req: PerfRequest,
  kind: ReportKind | null,
  storage: ReportStorage,
  meta: StoredMeta | null,
  now: number,
): Promise<PerfResponse> {
  if (!meta) return { status: 404, json: { error: 'No such valley' } };
  const seat = await seatOf(meta, req.authorization);
  if (seat === null) return { status: 401, json: { error: 'A seat token is needed' } };
  if (req.method === 'GET') {
    const all = await storage.listReports();
    return { status: 200, json: { reports: kind ? all.filter((r) => r.kind === kind) : all } };
  }
  if (req.method !== 'PUT') return { status: 405, json: { error: 'Method not allowed' } };
  if (!kind) return { status: 404, json: { error: 'Which kind of report?' } };
  const limit = MAX_REPORT_CHARS[kind];
  if (req.contentLength !== null && req.contentLength > limit)
    return { status: 413, json: { error: 'Too large' } };
  const text = await req.body(limit);
  if (text === null) return { status: 413, json: { error: 'Too large' } };
  let input: unknown;
  try {
    input = JSON.parse(text);
  } catch {
    return { status: 400, json: { error: 'Bad request' } };
  }
  const report = parseReport(kind, input);
  if (!report) return { status: 400, json: { error: `Not a ${kind} report` } };
  await storage.addReport({ ...report, seat, created: now }, REPORTS_KEPT[kind]);
  return { status: 201, json: { stored: true } };
}

/** In-memory reports for tests and the dev relay (which saves them beside the valley). */
export class MemoryReports implements ReportStorage {
  private reports: StoredReport[] = [];
  onChange: (() => void) | null = null;

  static restore(reports: StoredReport[]): MemoryReports {
    const s = new MemoryReports();
    s.reports = [...reports];
    return s;
  }

  dump(): StoredReport[] {
    return [...this.reports];
  }

  addReport(report: StoredReport, keep: number): Promise<void> {
    this.reports = trimReports([...this.reports, report], { ...REPORTS_KEPT, [report.kind]: keep });
    this.onChange?.();
    return Promise.resolve();
  }

  listReports(): Promise<StoredReport[]> {
    return Promise.resolve([...this.reports]);
  }
}
