// What of the evening walk belongs to the table and not to the street: the card at the door, and the way
// while it is being laid. (The lantern by the clock hangs from the clock's own sign, ui/TopBar.tsx.)
import type { Session } from '../../app/session';
import { WalkDoor } from './WalkDoor';
import { WayCard } from './WayCard';
import './walk.css';

export function EveningWalk({ session }: { session: Session }) {
  return (
    <>
      <WalkDoor session={session} />
      <WayCard session={session} />
    </>
  );
}
