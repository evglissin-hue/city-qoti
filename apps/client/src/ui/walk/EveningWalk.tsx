// Everything of the evening walk that belongs to the table and not to the street: the lantern by the clock,
// the card at the door, and the way while it is being laid.
import type { Session } from '../../app/session';
import { WalkDoor, WalkOffer } from './WalkDoor';
import { WayCard } from './WayCard';
import './walk.css';

export function EveningWalk({ session }: { session: Session }) {
  return (
    <>
      <WalkOffer session={session} />
      <WalkDoor session={session} />
      <WayCard session={session} />
    </>
  );
}
