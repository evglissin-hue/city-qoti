// The notes script (scripts/notes.mjs, `npm run notes`): reads a valley link and writes what the
// valley kept for its builders as Markdown.
import { describe, expect, it } from 'vitest';
import { FRAME_BUCKETS_MS as PROTOCOL_BUCKETS, type StoredReport } from '@qoti/protocol';
import { FRAME_BUCKETS_MS, notesMarkdown, parseLink, quantile } from '../scripts/notes.mjs';

const ID = '0123456789abcdef0123456789abcdef';
const context = {
  build: 'abc1234',
  simVersion: 'sim1',
  turn: 40,
  tick: 900,
  hash: { t: 30, h: 'f00d' },
  browser: 'Test',
};

describe('npm run notes', () => {
  it('reads the origin, valley and token from an invite link, and nothing else', () => {
    expect(parseLink(`https://city.example.dev/#v=${ID}&s=1&k=tok`)).toEqual({
      origin: 'https://city.example.dev',
      valleyId: ID,
      token: 'tok',
      seat: 1,
    });
    expect(parseLink(`http://localhost:5173/?debug#v=${ID}&s=0&k=t`)?.origin).toBe('http://localhost:5173');
    expect(parseLink('https://city.example.dev/')).toBeNull();
    expect(parseLink(`https://city.example.dev/#v=nothex&k=t`)).toBeNull();
    expect(parseLink('not a link')).toBeNull();
  });

  it('buckets frame times as the protocol does', () => {
    expect(FRAME_BUCKETS_MS).toEqual([...PROTOCOL_BUCKETS]);
    const b = new Array<number>(FRAME_BUCKETS_MS.length + 1).fill(0);
    b[2] = 90;
    b[6] = 10;
    expect(quantile(b, 0.5)).toBe('17 ms or less');
    expect(quantile(b, 0.95)).toBe('50 ms or less');
    expect(quantile(new Array<number>(10).fill(0), 0.5)).toBe('-');
  });

  it('writes notes, crashes, frame times and perf runs, with a line to stand where a note was written', () => {
    const empty = () => ({ frames: 0, buckets: new Array<number>(FRAME_BUCKETS_MS.length + 1).fill(0) });
    const reports: StoredReport[] = [
      {
        kind: 'note',
        ...context,
        seat: 1,
        created: Date.UTC(2026, 11, 19, 20, 5),
        text: 'The mill sails spin backwards',
        camera: { x: 1, z: 2, yaw: 0.5, pitch: 0.8, distance: 30 },
        lens: 'hearth',
        quality: 'high',
        picture: 'data:image/jpeg;base64,AAAA',
      },
      {
        kind: 'crash',
        ...context,
        seat: 0,
        created: 1,
        where: 'window',
        message: 'TypeError: x',
        stack: 'TypeError: x\n    at f (a.ts:1:1)',
      },
      {
        kind: 'frames',
        seat: 0,
        created: 2,
        build: 'abc1234',
        gpu: 'Iris',
        pixelRatio: 2,
        screen: [1440, 900],
        quality: 'medium',
        seconds: 300,
        states: {
          moving: { frames: 100, buckets: [0, 0, 100, 0, 0, 0, 0, 0, 0, 0] },
          still: empty(),
          idle: empty(),
        },
      },
    ];
    const md = notesMarkdown({
      valleyId: ID,
      origin: 'https://city.example.dev',
      pulled: 3,
      reports,
      runs: [],
      pictureOf: () => 'shots/notes/x.jpg',
    });
    expect(md).toContain('## Notes to the builders (1)');
    expect(md).toContain('> The mill sails spin backwards');
    expect(md).toContain('__qoti.view({"x":1,"z":2,"yaw":0.5,"pitch":0.8,"distance":30})');
    expect(md).toContain('`shots/notes/x.jpg`');
    expect(md).toContain('window: TypeError: x');
    expect(md).toContain('| 100, 17 ms or less, 17 ms or less |');
    expect(md).toContain('## Measure this laptop (0)');
    expect(md).not.toMatch(/\u2014/);
  });
});
