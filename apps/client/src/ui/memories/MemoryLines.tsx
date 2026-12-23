// What places would lose, written out in the question that asks for it (ui/RemovalConfirm.tsx).
import type { MemoriesAtStake } from '@qoti/sim';
import { capital } from '../format';

export function MemoryLines({ stake }: { stake: readonly MemoriesAtStake[] }) {
  return (
    <ul class="memory-lines" data-testid="memory-lines">
      {stake.map((p) => (
        <li key={p.place}>
          {stake.length > 1 && <h4>{capital(p.name)}</h4>}
          {p.memories.map((m) => (
            <p key={`${m.day}:${m.kind}`}>{m.text}</p>
          ))}
        </li>
      ))}
    </ul>
  );
}
