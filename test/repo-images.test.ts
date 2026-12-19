import { execFileSync } from 'node:child_process';
import { statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Screenshots go on the pull request or in a CI artifact, not in the tree (CLAUDE.md, Workflow).
// By December 2026 the tree had grown 3,247 tracked shots, 2 GB that every clone, session and CI
// job paid for. This test holds the line: the pictures and clips git tracks stay inside a small
// budget, so a folder of shots fails here before it lands. The curated set is listed in
// docs/build/screenshots/README.md; the game's own pictures count too.
const root = fileURLToPath(new URL('..', import.meta.url));

/** What counts as a picture or a clip. Audio is the game's own and is not counted here. */
const MEDIA = /\.(png|jpe?g|webp|gif|avif|bmp|tiff?|mp4|webm|mov)$/i;

/** The whole tree's pictures and clips, in bytes. About 8.5 MB at the cut (2026-12-19). */
export const MEDIA_BYTES_BUDGET = 12_000_000;
/** How many there may be. 37 at the cut. */
export const MEDIA_COUNT_BUDGET = 60;
/** No single picture over this: a shot that big belongs on the pull request. */
export const MEDIA_FILE_BUDGET = 1_100_000;

function trackedMedia(): { path: string; bytes: number }[] {
  const out = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8', maxBuffer: 64 << 20 });
  return out
    .split('\0')
    .filter((p) => MEDIA.test(p))
    .map((path) => {
      let bytes = 0;
      try {
        bytes = statSync(join(root, path)).size;
      } catch {
        // Deleted in the working tree but still in the index: it costs nothing on disk.
      }
      return { path, bytes };
    });
}

describe('pictures in the tree', () => {
  const media = trackedMedia();

  it('stay inside the byte budget', () => {
    const total = media.reduce((sum, m) => sum + m.bytes, 0);
    const biggest = [...media]
      .sort((a, b) => b.bytes - a.bytes)
      .slice(0, 5)
      .map((m) => `${m.path} (${(m.bytes / 1e6).toFixed(2)} MB)`);
    expect(
      total,
      `tracked pictures and clips weigh ${(total / 1e6).toFixed(1)} MB, over ${MEDIA_BYTES_BUDGET / 1e6} MB. ` +
        `Put screenshots on the pull request instead (docs/build/screenshots/README.md). Biggest: ${biggest.join(', ')}`,
    ).toBeLessThanOrEqual(MEDIA_BYTES_BUDGET);
  });

  it('stay few', () => {
    expect(
      media.length,
      `${media.length} tracked pictures and clips, over ${MEDIA_COUNT_BUDGET}. Screenshots go on the pull request.`,
    ).toBeLessThanOrEqual(MEDIA_COUNT_BUDGET);
  });

  it('are each small', () => {
    const big = media.filter((m) => m.bytes > MEDIA_FILE_BUDGET).map((m) => m.path);
    expect(big, 'pictures over the per-file budget').toEqual([]);
  });
});
