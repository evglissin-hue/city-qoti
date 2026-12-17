// P12D: what the evening edition says of a turn-out (docs/build/cycle-p12-one-valley.md). Pure: a
// function of saved state, so both seats' editions read alike. On the eve, what the hands did; on the
// day the trouble came, what it spared and what it did not; on a raid's evening, the kept door.
import type { Building, EditionLine, WorldState } from '../contracts';
import { findById } from '../state/entities';
import { floodRanking, handsText, TURN_OUT_SANDBAGS, turnOutNumber } from '../systems/projects/turnout';
import { capitalized, outletName } from './gaps';

/** "the Underbank house", "the mill": a building as the edition names it. */
export function turnOutBuildingName(state: WorldState, b: Building): string {
  for (const h of state.households) if (h.homeId === b.id) return `the ${h.family} house`;
  return outletName(state, b);
}

/** The edition's line about the turn-out on evening `day`, or null. */
export function turnOutEditionLine(state: WorldState, day: number): EditionLine | null {
  const t = state.projects.turnOut.active;
  if (!t) return null;
  const hands = t.volunteers.length;
  const line = (text: string): EditionLine => ({ text, seats: [t.calledBy], refs: refsOf(t.buildings) });
  if (t.kind === 'raid') {
    if (day !== t.day || hands === 0) return null;
    const store = t.buildings[0] ? findById(state.buildings, t.buildings[0]) : undefined;
    const where = store ? `the door of ${turnOutBuildingName(state, store)}` : 'a door';
    return line(
      `${capitalized(handsText(hands))} kept ${where} all evening, and did not once ask what was for supper.`,
    );
  }
  if (day === t.day) {
    if (hands === 0) return line('A turn-out was called and nobody came. The town will hear about it.');
    if (t.kind === 'flood') {
      const n = t.buildings.length;
      return line(
        `${capitalized(handsText(hands))} filled ${turnOutNumber(n * TURN_OUT_SANDBAGS)} sandbags along the bank today. The water is due tomorrow; so, they say, are the backaches.`,
      );
    }
    return line(
      `${capitalized(handsText(hands))} spread straw over ${turnOutNumber(t.tiles.length)} ${t.tiles.length === 1 ? 'patch' : 'patches'} of wheat today, against tomorrow's frost.`,
    );
  }
  if (day !== t.troubleDay || hands === 0) return null;
  if (t.kind === 'flood') {
    const bags = t.buildings.length * TURN_OUT_SANDBAGS;
    const spared =
      t.buildings.length > 0 ? findById(state.buildings, firstRanked(state, t.buildings)) : undefined;
    let hit: Building | undefined;
    for (const b of floodRanking(state)) {
      if (t.buildings.includes(b.id) || !b.rt?.flooded) continue;
      hit = b;
      break;
    }
    const head = `${capitalized(handsText(hands))} and ${turnOutNumber(bags)} sandbags.`;
    if (!spared) return line(`${head} The water came before the bags were filled.`);
    const dry = capitalized(turnOutBuildingName(state, spared));
    return line(
      hit
        ? `${head} ${dry} stayed dry; ${turnOutBuildingName(state, hit)} did not.`
        : `${head} ${dry} stayed dry, and so did everything else worth the name.`,
    );
  }
  const n = t.tiles.length;
  return line(
    `${capitalized(handsText(hands))} and a barn's worth of straw. ${capitalized(turnOutNumber(n))} ${n === 1 ? 'patch' : 'patches'} of wheat came through the frost; the rest took it as wheat does.`,
  );
}

/** The richest of `ids` as the hands ranked them (the one the edition names). */
function firstRanked(state: WorldState, ids: readonly number[]): number {
  for (const b of floodRanking(state)) if (ids.includes(b.id)) return b.id;
  return ids[0]!;
}

function refsOf(ids: readonly number[]): string[] {
  return ids.slice(0, 4).map((id) => `building:${id}`);
}
