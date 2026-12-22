// The Town the bench plays on from, so no run has to reach one from founding: the outcomes' year, the
// audit's Town run and the bench's own checks.
import { existsSync, readFileSync } from 'node:fs';
import { deserialize, type WorldState } from '@qoti/sim';
import { sealedTown } from './townScenes';

/** The Town the bench plays on from (`apps/client/scripts/grow-fixture.mjs` grows it). */
export const TOWN_FIXTURE = new URL('../../../apps/client/src/app/fixtures/town.qoti', import.meta.url);

/** The Town fixture, or while there is none a grown Village given the rank and the era by hand. */
export function fixtureTown(): WorldState {
  return existsSync(TOWN_FIXTURE) ? deserialize(readFileSync(TOWN_FIXTURE)) : sealedTown().world;
}
