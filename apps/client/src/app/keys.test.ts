// @vitest-environment happy-dom
// One press does one thing. For two days T turned the card over and tipped the camera with it, because
// the camera listens to the window on its own and nobody compared the two lists.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CAMERA_KEYS } from '../input/camera';
import { copy } from '../ui/copy';
import { panels } from '../ui/panels';

const source = readFileSync(`${process.cwd()}/apps/client/src/app/session.ts`, 'utf8');
const from = source.indexOf('private globalKey(');
const globalKey = source.slice(from, source.indexOf('\n  }\n', from));
/** The keys the valley answers to wherever the pointer is (session.ts, globalKey). */
const valley = [...new Set([...globalKey.matchAll(/case '([^']+)':/g)].map((m) => m[1]!.toLowerCase()))];
/** The keys that open a book, and I, which picks up what is under the pointer (input/manager.ts). */
const books = [...panels.flatMap((p) => (p.key ? [p.key] : [])), 'i'];

describe('the keys', () => {
  it('finds the lists it compares', () => {
    expect(valley).toEqual(expect.arrayContaining([' ', '1', 'tab', 't', 'v', 'y', '?', 'escape']));
    expect(books.length).toBeGreaterThan(10);
  });

  it('gives every key one use: the camera, the valley or a book', () => {
    const uses = [...CAMERA_KEYS, ...valley, ...books];
    const twice = uses.filter((k, i) => uses.indexOf(k) !== i);
    expect(twice).toEqual([]);
  });

  it('says on the controls card how to tilt the view', () => {
    const tilt = copy.help.rows.find(([, what]) => /tilt/i.test(what));
    expect(tilt?.[0]).toBe('F and G');
    expect(CAMERA_KEYS).toEqual(expect.arrayContaining(['f', 'g']));
  });
});
