// P7J: the County Show's dry run (docs/build/cycle-p7j-county-show.md). The autoplayer plays each seed
// for some years and prints each show's classes: the measure, the value judged, the bar and the
// rosette. `npm run show -w @qoti/bench [seeds] [days]` (default willow,hazel over 72 days, three shows).
import { content } from '@qoti/content';
import type { WorldState } from '@qoti/sim';
import { autoplay } from './autoplay';

const ROSETTE = ['-', 'HC', '3rd', '2nd', '1st'];

export interface ShowRow {
  seed: string;
  year: number;
  rank: string;
  classes: { cls: string; raw: number; value: number; rosette: number }[];
  prize?: string;
}

/** Plays `seed` for `days` and returns every show judged, with the rank at the judging. */
export function showRun(seed: string, days: number): ShowRow[] {
  const rows: ShowRow[] = [];
  let seen = 0;
  const look = (w: WorldState) => {
    const r = w.show.results;
    if (r.length > seen) {
      const s = r[r.length - 1]!;
      rows.push({
        seed,
        year: s.year,
        rank: w.charter.rank,
        classes: s.classes,
        ...(s.prize && { prize: s.prize }),
      });
      seen = r.length;
    }
  };
  autoplay(seed, days, { onHour: look });
  return rows;
}

export function formatShow(rows: readonly ShowRow[]): string {
  const def = content.show!;
  const head = ['seed    yr rank    ', ...def.classes.map((c) => c.id.padEnd(16))].join(' ');
  const lines = rows.map((r) =>
    [
      `${r.seed.padEnd(7)} ${String(r.year + 1).padStart(2)} ${r.rank.padEnd(8)}`,
      ...r.classes.map(
        (c) => `${ROSETTE[c.rosette]!.padStart(3)} ${String(c.value).padStart(5)}/${String(c.raw).padEnd(6)}`,
      ),
      r.prize ?? '',
    ].join(' '),
  );
  return [head, ...lines].join('\n');
}

if (process.argv[1]?.endsWith('show.ts')) {
  const seeds = (process.argv[2] ?? 'willow,hazel').split(',');
  const days = Number(process.argv[3] ?? 72);
  const all: ShowRow[] = [];
  for (const s of seeds) all.push(...showRun(s, days));
  console.log(formatShow(all));
}
