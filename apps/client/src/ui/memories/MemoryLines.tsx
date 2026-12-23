// What places would lose, written out in the question that asks for it (ui/RemovalConfirm.tsx): each as it
// was written, in the ink of its season, with the small thing it left.
import { memoryKindById } from '@qoti/content';
import type { MemoriesAtStake } from '@qoti/sim';
import { capital } from '../format';
import { KeepsakePicture } from './KeepsakePicture';
import { dated } from './telling';
import './memories.css';

export function MemoryLines({ stake }: { stake: readonly MemoriesAtStake[] }) {
  return (
    <ul class="memory-lines" data-testid="memory-lines">
      {stake.flatMap((p) => [
        ...(stake.length > 1
          ? [
              <li key={p.place}>
                <h4>{capital(p.name)}</h4>
              </li>,
            ]
          : []),
        ...p.memories.map((m) => (
          <li key={`${p.place}:${m.day}:${m.kind}`} class={`kept in-season-${dated(m.day).season}`}>
            <KeepsakePicture shape={memoryKindById.get(m.kind)?.keepsake ?? 'pebble'} />
            <p>{m.text}</p>
          </li>
        )),
      ])}
    </ul>
  );
}
