// The doors the coming gang would make for (`ThreatView.doors`: the richest stores as they stand, counted
// again each hour of the raid's day), each a button that shows it on the map. The Watch board and the trial card both ask for
// the Watch to be posted at a door, and a Town has a dozen of them.
import { Fragment } from 'preact';
import type { ThreatView } from '@qoti/sim';
import type { Session } from '../../app/session';
import { placeName } from '../format';

const MORE = ['one', 'another', 'a third'];

/**
 * Names for a few doors in running text, in order: "the granary", and where several share a name "one
 * storehouse", "another", "a third".
 */
export function doorWords(names: readonly string[]): string[] {
  const seen = new Map<string, number>();
  return names.map((name) => {
    if (names.filter((n) => n === name).length === 1) return `the ${name}`;
    const k = seen.get(name) ?? 0;
    seen.set(name, k + 1);
    return k === 0 ? `${MORE[0]} ${name}` : MORE[k]!;
  });
}

export function RaidDoors({ session, threat }: { session: Session; threat: ThreatView | null }) {
  void session.mirror.hamletRevision.value;
  const doors = (threat?.doors ?? []).flatMap((id) => session.mirror.buildings.get(id) ?? []);
  if (doors.length === 0) return null;
  const words = doorWords(doors.map((b) => placeName(b).toLowerCase()));
  return (
    <p class="small raid-doors" data-testid="raid-doors">
      They want the richest {doors.length === 1 ? 'door' : 'doors'}:{' '}
      {doors.map((b, i) => (
        <Fragment key={b.id}>
          {i > 0 && (i === doors.length - 1 ? ' and ' : ', ')}
          <button
            type="button"
            class="link-button"
            data-testid={`raid-door-${b.id}`}
            onClick={() => session.render?.focus(b.x, b.z)}
          >
            {words[i]}
          </button>
        </Fragment>
      ))}
      , as the stores stand. Two of the Watch at a door will hold it.
    </p>
  );
}
