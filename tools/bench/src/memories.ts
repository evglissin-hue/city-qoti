// What a town remembers (docs/spec/23-two-at-the-table.md, 2), for reading as a player would: every memory
// as it was written, where, and what was lost, over the days of a bench village.
//
//   npm run memories -w @qoti/bench -- [seeds, by commas] [days] [--raids]
//
// `--raids` sets the threat dial to standard.
import { MAP_SIZE, type WorldState } from '@qoti/sim';
import { autoplay } from './autoplay';

const flags = process.argv.slice(2).filter((a) => a.startsWith('--'));
const [seeds = 'oak,hazel,birch', days = '60'] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const raids = flags.includes('--raids');

for (const seed of seeds.split(',')) {
  const seen = new Set<string>();
  const kinds = new Map<string, number>();
  const lines: string[] = [];
  const read = (w: WorldState) => {
    for (const row of w.places) {
      for (const m of row.memories ?? []) {
        const key = `${m.kind}:${m.day}:${m.who.join('+')}`;
        if (seen.has(key)) continue;
        seen.add(key);
        kinds.set(m.kind, (kinds.get(m.kind) ?? 0) + 1);
        lines.push(
          `day ${String(m.day).padStart(2)} ${row.custom ?? row.name} (${m.tile % MAP_SIZE}, ${Math.floor(m.tile / MAP_SIZE)})\n       ${m.kind}: ${m.text}`,
        );
      }
    }
  };
  const start = performance.now();
  const h = autoplay(seed, Number(days), {
    village: true,
    ...(raids && { threat: 'standard' }),
    onHour: read,
  }).hamlet;
  const w = h.world;
  const keeping = w.places.filter((p) => p.memories);
  const by = [1, 2, 3, 4, 5].map((n) => keeping.filter((p) => Math.min(5, p.memories!.length) === n).length);
  console.log(`\n=== ${seed}, ${days} days (${Math.round((performance.now() - start) / 1000)} s)`);
  console.log(lines.join('\n'));
  console.log(
    `\n${seed}: ${w.residents.length} people, ${w.places.length} places, ${keeping.length} remember (${by.join('/')} with one to five); ` +
      `${w.keepsakes.written} written, ${w.keepsakes.lost} lost, ${w.keepsakes.orphans.length} waiting. ` +
      `${w.village.couples} couples, ${w.village.weddings} weddings.`,
  );
  console.log(
    [...kinds]
      .sort((a, b) => b[1] - a[1])
      .map(([k, n]) => `${k} ${n}`)
      .join(', '),
  );
  for (const p of keeping)
    if (p.regulars)
      console.log(
        `  ${p.name}: ${p.regulars
          .slice(0, 5)
          .map(([id, n]) => `${w.residents.find((r) => r.id === id)?.given} ${n}`)
          .join(', ')}`,
      );
}
