// The steam mill, coal and smoke (docs/spec/18-eras.md, Age of Steam; docs/build/i4-wave-notes.md,
// Rulings 19 to 22). I4B owns these numbers; all (tune).
import type { SteamTuning } from './types';

export const STEAM: SteamTuning = {
  coalPerDay: 1,
  room: 2,
  driveRadius: 6,
  coalDays: 4,
  smokePerCoal: 60,
  plumeLength: 10,
  plumeSpread: 3,
  noiseAtStack: 12,
};
