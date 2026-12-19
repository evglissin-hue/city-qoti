// Types for scripts/notes.mjs, for its test (test/notes-script.test.ts).
import type { PerfRun, StoredReport } from '@qoti/protocol';

export const FRAME_BUCKETS_MS: number[];
export function parseLink(
  link: string,
): { origin: string; valleyId: string; token: string; seat: number } | null;
export function quantile(buckets: number[], q: number): string;
export function notesMarkdown(input: {
  valleyId: string;
  origin: string;
  pulled: number;
  reports: StoredReport[];
  runs: PerfRun[];
  pictureOf: (note: StoredReport & { kind: 'note' }) => string | null;
}): string;
