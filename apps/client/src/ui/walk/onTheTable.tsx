// The lantern as it lies on the table beside the day's card (ui/table/objects.ts): from four, while there is
// a walk to go on, and gone with the evening. Taking it up lays the way.
import type { Session } from '../../app/session';
import { closeWay, eveningHour, layingWay, openWay, walkKey, walkTonight, walkWithout } from './evening';
import { LanternPicture } from './WalkDoor';

export function lanternShown(session: Session): boolean {
  return walkTonight(session);
}

export function lanternTitle(session: Session): string {
  if (walkWithout(session)) return 'Your lantern. Somebody is out without you.';
  const laid = (session.mirror.walk.value?.now?.way.length ?? 0) > 1;
  if (eveningHour(session.mirror.tick.value) === 'lay')
    return laid
      ? 'Your lantern, for this evening. The way is laid.'
      : 'Your lantern. Lay a way for this evening.';
  return 'Your lantern. Look over the way before you go, or press Y and go.';
}

export function takeLantern(session: Session): void {
  if (walkWithout(session)) walkKey(session);
  else if (layingWay.value) closeWay(session);
  else openWay(session);
}

export function LanternThing({ session }: { session: Session }) {
  return <LanternPicture lit={eveningHour(session.mirror.tick.value) === 'go'} />;
}
