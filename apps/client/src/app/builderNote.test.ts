import { describe, expect, it } from 'vitest';
import { MAX_NOTE_PICTURE_CHARS } from '@qoti/protocol';
import { notePicture } from './builderNote';

describe("a note's picture", () => {
  it('takes the largest view that fits under the cap', () => {
    const asked: [number, number][] = [];
    const url = notePicture((w, q) => {
      asked.push([w, q]);
      return `data:image/jpeg;base64,${'A'.repeat(w === 640 ? 1000 : MAX_NOTE_PICTURE_CHARS)}`;
    });
    expect(asked.map(([w]) => w)).toEqual([1280, 960, 640]);
    expect(url?.length).toBeLessThanOrEqual(MAX_NOTE_PICTURE_CHARS);
  });

  it('stops at the first that fits', () => {
    const asked: number[] = [];
    notePicture((w) => {
      asked.push(w);
      return 'data:image/jpeg;base64,AAAA';
    });
    expect(asked).toEqual([1280]);
  });

  it('goes without when nothing could be drawn, or nothing fits', () => {
    expect(notePicture(() => null)).toBeNull();
    expect(notePicture(() => `data:image/jpeg;base64,${'A'.repeat(MAX_NOTE_PICTURE_CHARS)}`)).toBeNull();
    expect(notePicture(() => 'blob:nope')).toBeNull();
  });
});
