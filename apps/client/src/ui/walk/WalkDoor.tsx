// The walk at home (docs/spec/23-two-at-the-table.md, 3): a small lantern hung under the clock while there
// is a walk to go on, and a card at the door when the other of you has gone out, with one key to come along,
// then or at any point on the way. Neither opens by itself, neither covers anything, and both are gone with
// the evening.
import { walkStep, type Walk } from '@qoti/sim';
import type { Session } from '../../app/session';
import { eveningHour, layingWay, openWay, walkDeed, walkKey, walkWithout } from './evening';
import { hex, partnerOf, seatOf } from './words';

/** A lantern on its hook, lit from five. */
export function LanternPicture({ lit = true }: { lit?: boolean }) {
  return (
    <svg
      class={`pictogram walk-lantern ${lit ? 'lit' : ''}`}
      width="44"
      height="44"
      viewBox="0 0 44 44"
      aria-hidden="true"
    >
      <circle class="walk-lantern-glow" cx="22" cy="25" r="17" />
      <path class="line" d="M22 3.4c-3.4 0-5.4 2-5.4 4.6" />
      <path class="inked of-slate" d="M13.4 15.2 17.6 8h8.8l4.2 7.2z" />
      <path class="inked of-straw" d="M14.4 15.2h15.2l-1.4 18.4H15.8z" />
      <path
        class="flat of-coral walk-lantern-flame"
        d="M22 18.6c3.6 3.6 4.4 5.8 4.4 8a4.4 4.4 0 0 1-8.8 0c0-2.2.8-4.4 4.4-8z"
      />
      <path class="fine" d="M18.6 15.4l-.6 18M25.4 15.4l.6 18" />
      <path class="inked of-slate" d="M12.6 33.6h18.8v4.2H12.6z" />
    </svg>
  );
}

/** The one small quiet thing by the clock. */
export function WalkOffer({ session }: { session: Session }) {
  const deed = walkDeed(session);
  if (deed !== 'off' || layingWay.value) return null;
  return (
    <button
      type="button"
      class="walk-offer"
      data-testid="walk-offer"
      title="The light is at its best. Go out for the evening walk (Y)."
      aria-label="Go out for the evening walk"
      onClick={() => walkKey(session)}
    >
      <LanternPicture />
      <kbd>Y</kbd>
    </button>
  );
}

/** What the door card says: who is out, and how far they have got. */
export function doorWords(w: Pick<Walk, 'stage' | 'since' | 'way'>, name: string, tick: number): string {
  if (w.stage === 'sat') return `${name} is sitting down at the end of the way.`;
  if (tick < w.since) return `${name} is at the door with a coat on and a lantern lit.`;
  const share = walkStep(w, tick) / Math.max(1, w.way.length - 1);
  if (share < 0.25) return `${name} has gone out for the evening walk.`;
  return share < 0.75
    ? `${name} is half way round the town by now.`
    : `${name} is nearly at the end of the way.`;
}

export function WalkDoor({ session }: { session: Session }) {
  const m = session.mirror;
  const w = walkWithout(session);
  const who = w && seatOf(session, w.walkers[0]?.seat ?? 0);
  if (w && who)
    return (
      <div class="walk-door" style={{ '--seat': hex(who.color) }} data-testid="walk-door" role="status">
        <LanternPicture />
        <span>{doorWords(w, who.name, m.tick.value)}</span>
        <button type="button" class="primary" data-testid="walk-join" onClick={() => walkKey(session)}>
          Come along <kbd>Y</kbd>
        </button>
      </div>
    );
  // Before it sets off: the other of you has begun to lay it.
  const laying = m.walk.value?.now;
  const other = partnerOf(session);
  if (!laying || laying.stage !== 'way' || layingWay.value || !other) return null;
  if (!laying.points.some((p) => p.seat === other.seat) || eveningHour(m.tick.value) === 'late') return null;
  return (
    <div
      class="walk-door slight"
      style={{ '--seat': hex(other.color) }}
      data-testid="walk-door"
      role="status"
    >
      <LanternPicture lit={false} />
      <span>{other.name} is laying this evening's way.</span>
      <button type="button" data-testid="walk-lay-too" onClick={() => openWay(session)}>
        Lay it too
      </button>
    </div>
  );
}
