import { afterEach, describe, expect, it, vi } from 'vitest';
import { REPORTS_KEPT, type ReportInput } from '@qoti/protocol';
import { SoloReports, reportStore, type ReportTarget } from './reports';

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  clear(): void {
    this.map.clear();
  }
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  key(i: number): string | null {
    return [...this.map.keys()][i] ?? null;
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

const VALLEY = '0123456789abcdef0123456789abcdef';
const solo: ReportTarget = { valleyId: VALLEY, seat: 0, token: '', mode: 'solo' };
const online: ReportTarget = { valleyId: VALLEY, seat: 1, token: 'tok', mode: 'online' };

const context = {
  build: 'abc1234',
  simVersion: 'sim-1',
  turn: 12,
  tick: 480,
  hash: { t: 10, h: '99' },
  browser: 'Test',
};

const crash = (message: string): ReportInput => ({
  kind: 'crash',
  ...context,
  where: 'window',
  message,
  stack: '',
});

const note: ReportInput & { kind: 'note' } = {
  kind: 'note',
  ...context,
  text: 'The mill sails spin backwards',
  camera: { x: 1, z: 2, distance: 30, yaw: 0.5, pitch: 0.8 },
  lens: 'build',
  quality: 'medium',
  picture: 'data:image/jpeg;base64,AAAA',
};

describe('where a valley keeps its reports for the builders', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('solo: keeps them on this device, stamped with the seat and the time, oldest first', async () => {
    const storage = new MemoryStorage();
    let now = 1000;
    const store = new SoloReports(solo, storage, () => now++);
    expect(await store.put(crash('one'))).toBe(true);
    expect(await store.put(crash('two'))).toBe(true);
    const list = (await store.list())!;
    expect(list.map((r) => (r.kind === 'crash' ? r.message : ''))).toEqual(['one', 'two']);
    expect(list[0]).toMatchObject({ seat: 0, created: 1000 });
    expect(storage.getItem(store.key)).not.toBeNull();
  });

  it("solo: keeps a note without its picture, and only each kind's last few", async () => {
    const store = new SoloReports(solo, new MemoryStorage());
    await store.put(note);
    for (let i = 0; i < REPORTS_KEPT.crash + 3; i++) await store.put(crash(`c${i}`));
    const list = (await store.list())!;
    const kept = list.filter((r) => r.kind === 'crash');
    expect(kept).toHaveLength(REPORTS_KEPT.crash);
    expect(kept[0]!.kind === 'crash' && kept[0]!.message).toBe('c3');
    const n = list.find((r) => r.kind === 'note');
    expect(n?.kind === 'note' && n.picture).toBeNull();
    expect(n?.kind === 'note' && n.text).toBe(note.text);
  });

  it('solo: says no when there is no storage, or it is full', async () => {
    expect(await new SoloReports(solo, null).put(crash('x'))).toBe(false);
    const full = new MemoryStorage();
    full.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    expect(await new SoloReports(solo, full).put(crash('x'))).toBe(false);
  });

  it("online: puts a report on the valley's route with the seat's token, and lists them", async () => {
    const calls: { url: string; init: RequestInit | undefined }[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push({ url, init });
        if (init?.method === 'PUT') return new Response(null, { status: 201 });
        return new Response(JSON.stringify({ reports: [{ kind: 'crash', message: 'x' }] }), { status: 200 });
      }),
    );
    const store = reportStore(online);
    expect(await store.put(note)).toBe(true);
    expect(calls[0]!.url).toBe(`/api/valleys/${VALLEY}/reports/note`);
    expect(calls[0]!.init?.method).toBe('PUT');
    expect((calls[0]!.init?.headers as Record<string, string>).authorization).toBe('Bearer tok');
    const body = JSON.parse(String(calls[0]!.init?.body)) as Record<string, unknown>;
    expect(body.kind).toBeUndefined();
    expect(body.text).toBe(note.text);
    expect(body.picture).toBe(note.picture);
    expect(await store.list()).toEqual([{ kind: 'crash', message: 'x' }]);
    expect(calls[1]!.url).toBe(`/api/valleys/${VALLEY}/reports`);
  });

  it('online: never throws; an offline or refused report reads as not kept', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );
    const store = reportStore(online);
    expect(await store.put(crash('x'))).toBe(false);
    expect(await store.list()).toBeNull();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('no', { status: 413 })),
    );
    expect(await store.put(crash('x'))).toBe(false);
  });
});
