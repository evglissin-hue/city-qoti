// What the hover on the ground says of a bench or a well where something happened: the newest thing, in
// its own words, and how many more there are to read.
import { memoryKindById } from '@qoti/content';
import { MAP_SIZE, TILE_FP, type PlaceMemory } from '@qoti/sim';
import type { Session } from '../../app/session';
import { thingsWord } from '../../input/stakeWords';
import type { Mirror } from '../../state/mirror';
import { KeepsakePicture } from './KeepsakePicture';
import { dated } from './telling';
import './memories.css';

/** The memories a piece holds the spot of (a building, its place's), newest first. */
export function keptBy(m: Pick<Mirror, 'decor' | 'placeOf'>, id: number): PlaceMemory[] {
  const place = m.placeOf(id);
  if (!place?.memories) return [];
  const d = m.decor.get(id);
  const near = (t: number) =>
    !d ||
    Math.max(
      Math.abs((t % MAP_SIZE) - Math.floor(d.fx / TILE_FP)),
      Math.abs(Math.floor(t / MAP_SIZE) - Math.floor(d.fz / TILE_FP)),
    ) <= 1;
  return place.memories.filter((x) => near(x.tile)).reverse();
}

export function Remembered({ session, id }: { session: Session; id: number }) {
  const m = session.mirror;
  void m.placesRevision.value;
  const [memory, ...more] = keptBy(m, id);
  if (!memory) return null;
  return (
    <div class={`peek-memory in-season-${dated(memory.day).season}`} data-testid="peek-memory">
      <KeepsakePicture shape={memoryKindById.get(memory.kind)?.keepsake ?? 'pebble'} />
      <p>{memory.text}</p>
      {more.length > 0 && (
        <span class="peek-memory-more">
          And {thingsWord(more.length).split(' ')[0]} more. The place has a page of them.
        </span>
      )}
    </div>
  );
}
