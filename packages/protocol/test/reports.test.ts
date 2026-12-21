import { describe, expect, it } from 'vitest';
import type { PerfRequest } from '../src/perf';
import {
  FRAME_BUCKETS_MS,
  handleReport,
  MAX_NOTE_PICTURE_CHARS,
  MAX_REPORT_CHARS,
  MemoryReports,
  parseReport,
  REPORT_ROUTE,
  REPORT_TEXT_CAPS,
  REPORTS_KEPT,
  trimReports,
  type BuilderNoteInput,
  type CrashReportInput,
  type FrameSampleInput,
  type ReportKind,
  type StoredReport,
} from '../src/reports';
import type { StoredMeta } from '../src/storage';
import { sha256Hex } from '../src/tokens';

async function meta(): Promise<StoredMeta> {
  return {
    valley: { valleyId: 'a'.repeat(32), seed: 's', settings: {} } as unknown as StoredMeta['valley'],
    tokenHashes: [await sha256Hex('seat-0-token'), await sha256Hex('seat-1-token')],
    nextTurn: 1,
    simVersion: null,
  };
}

const where = {
  build: 'abc123',
  simVersion: 'abc123',
  turn: 812,
  tick: 4060,
  hash: { t: 800, h: 'f00d' },
  browser: 'TestBrowser/1',
};

const crash = (message = 'boom'): CrashReportInput => ({
  ...where,
  where: 'interface',
  message,
  stack: 'Error: boom\n    at Panel (panel.tsx:1:1)',
});

const note = (text = 'The bakery smoke looks like a ladder'): BuilderNoteInput => ({
  ...where,
  text,
  camera: { x: 64, z: 60, distance: 40, yaw: 0.5, pitch: 0.9 },
  lens: 'hearth',
  quality: 'high',
  picture: 'data:image/jpeg;base64,/9j/4AAQ',
});

const empty = () => ({ frames: 0, buckets: new Array<number>(FRAME_BUCKETS_MS.length + 1).fill(0) });
const frames = (): FrameSampleInput => ({
  build: 'abc123',
  gpu: 'ANGLE (Intel, Iris Xe)',
  pixelRatio: 2,
  screen: [1440, 900],
  quality: 'high',
  seconds: 300,
  states: {
    moving: { frames: 3, buckets: [0, 0, 2, 1, 0, 0, 0, 0, 0, 0] },
    still: empty(),
    idle: { frames: 10, buckets: [0, 0, 10, 0, 0, 0, 0, 0, 0, 0] },
  },
});

function req({
  text: raw,
  payload,
  ...over
}: Partial<Omit<PerfRequest, 'body'>> & { text?: string; payload?: unknown }): PerfRequest {
  const text = raw ?? JSON.stringify(payload ?? crash());
  return {
    method: 'PUT',
    authorization: 'Bearer seat-0-token',
    contentLength: text.length,
    ...over,
    body: async (limit) => (text.length > limit ? null : text),
  };
}

const stored = (kind: ReportKind, created: number, seat = 0): StoredReport =>
  ({
    ...(kind === 'crash' ? crash(`c${created}`) : kind === 'note' ? note(`n${created}`) : frames()),
    kind,
    seat,
    created,
  }) as StoredReport;

describe('the reports route', () => {
  it('matches the three kinds and the bare list, and nothing else', () => {
    const id = 'b'.repeat(32);
    expect(REPORT_ROUTE.exec(`/api/valleys/${id}/reports`)?.slice(1)).toEqual([id, undefined]);
    for (const k of ['crash', 'note', 'frames'])
      expect(REPORT_ROUTE.exec(`/api/valleys/${id}/reports/${k}`)?.[2]).toBe(k);
    expect(REPORT_ROUTE.test(`/api/valleys/${id}/reports/other`)).toBe(false);
    expect(REPORT_ROUTE.test(`/api/valleys/${id.toUpperCase()}/reports`)).toBe(false);
  });

  it('needs a valley and a seat token, for reading and for writing', async () => {
    const store = new MemoryReports();
    expect((await handleReport(req({}), 'crash', store, null, 1)).status).toBe(404);
    const m = await meta();
    for (const authorization of [null, 'Bearer wrong', 'seat-0-token']) {
      expect((await handleReport(req({ authorization }), 'crash', store, m, 1)).status).toBe(401);
      expect((await handleReport(req({ authorization, method: 'GET' }), null, store, m, 1)).status).toBe(401);
    }
    expect(await store.listReports()).toEqual([]);
  });

  it('stamps the seat and the time from the server, never the body', async () => {
    const store = new MemoryReports();
    const m = await meta();
    const payload = { ...crash(), seat: 0, created: 5 };
    const out = await handleReport(
      req({ payload, authorization: 'Bearer seat-1-token' }),
      'crash',
      store,
      m,
      1234,
    );
    expect(out.status).toBe(201);
    const [r] = await store.listReports();
    expect(r).toMatchObject({ kind: 'crash', seat: 1, created: 1234, message: 'boom', turn: 812 });
  });

  it('keeps each kind of report and lists all or one kind', async () => {
    const store = new MemoryReports();
    const m = await meta();
    await handleReport(req({ payload: crash() }), 'crash', store, m, 1);
    await handleReport(req({ payload: note() }), 'note', store, m, 2);
    await handleReport(req({ payload: frames() }), 'frames', store, m, 3);
    const all = await handleReport(req({ method: 'GET' }), null, store, m, 4);
    expect((all.json as { reports: StoredReport[] }).reports.map((r) => r.kind)).toEqual([
      'crash',
      'note',
      'frames',
    ]);
    const notes = await handleReport(req({ method: 'GET' }), 'note', store, m, 4);
    expect((notes.json as { reports: StoredReport[] }).reports).toHaveLength(1);
  });

  it('refuses what is not that kind of report, a bare PUT and other methods', async () => {
    const store = new MemoryReports();
    const m = await meta();
    const bad: [ReportKind, unknown][] = [
      ['crash', { ...crash(), where: 'elsewhere' }],
      ['crash', { ...crash(), turn: 'soon' }],
      ['crash', { ...crash(), hash: { t: 1 } }],
      ['note', { ...note(), text: '   ' }],
      ['note', { ...note(), picture: 'javascript:alert(1)' }],
      ['note', { ...note(), camera: { x: 1 } }],
      ['frames', { ...frames(), states: { moving: empty(), still: empty() } }],
      ['frames', { ...frames(), states: { ...frames().states, idle: { frames: 1, buckets: [1] } } }],
      ['frames', note()],
    ];
    for (const [kind, payload] of bad)
      expect((await handleReport(req({ payload }), kind, store, m, 1)).status).toBe(400);
    expect((await handleReport(req({ text: '{not json' }), 'crash', store, m, 1)).status).toBe(400);
    expect((await handleReport(req({}), null, store, m, 1)).status).toBe(404);
    for (const method of ['POST', 'DELETE'])
      expect((await handleReport(req({ method }), 'crash', store, m, 1)).status).toBe(405);
    expect(await store.listReports()).toEqual([]);
  });

  it('refuses bodies over each kind of cap, declared or read', async () => {
    const store = new MemoryReports();
    const m = await meta();
    const big = JSON.stringify({ ...crash(), stack: 'x'.repeat(MAX_REPORT_CHARS.crash) });
    expect((await handleReport(req({ text: big }), 'crash', store, m, 1)).status).toBe(413);
    expect((await handleReport(req({ text: big, contentLength: null }), 'crash', store, m, 1)).status).toBe(
      413,
    );
    const picture = `data:image/jpeg;base64,${'A'.repeat(MAX_NOTE_PICTURE_CHARS)}`;
    expect((await handleReport(req({ payload: { ...note(), picture } }), 'note', store, m, 1)).status).toBe(
      400,
    );
    expect(await store.listReports()).toEqual([]);
  });

  it('cuts long text to its cap instead of refusing it', () => {
    const r = parseReport('crash', { ...crash('m'.repeat(5000)), stack: 's'.repeat(50_000) });
    expect(r).toMatchObject({ kind: 'crash' });
    if (r?.kind !== 'crash') throw new Error('not a crash');
    expect(r.message).toHaveLength(REPORT_TEXT_CAPS.message);
    expect(r.stack).toHaveLength(REPORT_TEXT_CAPS.stack);
    const n = parseReport('note', note(`  ${'w'.repeat(2000)}  `));
    if (n?.kind !== 'note') throw new Error('not a note');
    expect(n.text).toHaveLength(REPORT_TEXT_CAPS.note);
  });

  it('keeps only the known fields', () => {
    const r = parseReport('note', { ...note(), extra: 'x'.repeat(10), seat: 4 });
    expect(r && 'extra' in r).toBe(false);
    expect(r && 'seat' in r).toBe(false);
  });
});

describe('trimReports', () => {
  it('keeps the newest of each kind, in the order they came', () => {
    const many = Array.from({ length: REPORTS_KEPT.crash + 5 }, (_, i) => stored('crash', i));
    const mixed = [stored('note', -1), ...many, stored('frames', 999)];
    const kept = trimReports(mixed);
    expect(kept.filter((r) => r.kind === 'crash').map((r) => r.created)).toEqual(
      many.slice(5).map((r) => r.created),
    );
    expect(kept[0]!.kind).toBe('note');
    expect(kept[kept.length - 1]!.kind).toBe('frames');
  });

  it('honors a smaller cap through the memory store', async () => {
    const store = new MemoryReports();
    for (let i = 0; i < 5; i++) await store.addReport(stored('note', i), 2);
    expect((await store.listReports()).map((r) => r.created)).toEqual([3, 4]);
  });
});
