// The steam mill, coal and smoke (docs/spec/18-eras.md, Age of Steam; docs/build/i4-wave-notes.md,
// Rulings 19 to 22). All (tune). Five days of coal in store outlast a winter's closed pass (at most
// four days); a day's coal makes a full plume.
import type { SteamTuning } from './types';

export const STEAM: SteamTuning = {
  coalPerDay: 1,
  room: 2,
  driveRadius: 6,
  coalDays: 5,
  smokePerCoal: 100,
  plumeLength: 10,
  plumeSpread: 3,
  noiseAtStack: 12,
};
