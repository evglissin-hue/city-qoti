// Guests at the inn and the evening's performances (docs/build/i4-wave-notes.md, Rulings 37 to 39).
// I4E owns these numbers; all (tune).
import type { TourismTuning } from './types';

export const TOURISM: TourismTuning = {
  arrivalsByRenown: [0, 1, 2, 3, 4, 6],
  seasonPermille: [800, 1500, 800, 300],
  oldTownMore: 2,
  pressMore: 1,
  nightsMin: 1,
  nightsMax: 3,
  stopsMax: 3,
  roomPennies: 150,
  arriveHour: 16,
  planHour: 18,
  leaveHour: 9,
  showDays: [2, 5],
  showDraw: 15,
  bandDay: 3,
  bandDraw: 12,
  bandmasterDraw: 6,
};
