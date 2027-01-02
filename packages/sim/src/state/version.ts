// Save versions (docs/spec/21-networking-and-saves.md, Version changes and The fresh start).
import { migrate7to8 } from './migrate8';
import { migrate8to9 } from './migrate9';
import { migrate9to10 } from './migrate10';
import { migrate10to11 } from './migrate11';
import { migrate11to12 } from './migrate12';
import { migrate12to13 } from './migrate13';
import { migrate13to14 } from './migrate14';
import { migrate14to15 } from './migrate15';
import { migrate15to16 } from './migrate16';

/**
 * Bump whenever the shape of saved state changes, and add a migration with a test. Version 6 is R1's
 * fresh start: the zones-first Ledger changed what a town is made of, so a valley saved before it is
 * refused (OLD_VALLEY), not converted, and migrations begin again from 6. Version 7 (the R1
 * playtest) adds the day's count of grown sites started, for the growth pass's second run at 13:00.
 * Version 8 is R2.0's: the evening round (footfall, places, gaps, street names, the evening's tally,
 * the evenings need, the lot fields and storeys, the `round` RNG stream). Version 9 is R3.0's: masters and
 * the Town Book (the nine masters' goods in every per-good array, craft and masters, supplies, the
 * Town Book, the thread counts, the skating spots fixed at the freeze). Version 10 is P7.0's: the town's
 * wish memory, Village projects and the County Show, all empty. Version 11 is P8's: the first days
 * guide's progress is kept by task (the lists tick in any order), and an older valley's starts empty.
 * Version 12 is P9I's: gatherings (picnics and tea parties), and an older valley has none.
 * Version 13 is P12.0's: one valley (marks, the turn-out, the carrier's goods shipped and put first,
 * all empty; an older valley has no lean). Version 14 is I4.0's: the Town (coal, glass and tea in every
 * per-good array, Port Amberly's trade row, three innovations, the `forfeits` money slot, the district
 * layer, the era, districts, trade contracts and guests, and the sealed Charters). Version 15 is two at
 * the table (the card, the walk, what places remember, the riddle, the meeting, the hand of
 * undertakings, the valley's turn and the things that take two: eight slices, all empty). Version 16 is the
 * first asks (what the two founding families asked for on the way in) and the hours a species could have
 * been seen in and was not, which make the next one likelier; both empty.
 */
export const SAVE_VERSION = 16;

/** The oldest save this game opens: R1's fresh start. */
export const OLDEST_SAVE_VERSION = 6;

export type SaveObject = Record<string, unknown> & { saveVersion: number };
export type Migration = (save: SaveObject) => SaveObject;

/** 6 to 7: the demand slice counts the grown sites started today; none yet. */
function addGrowthStarts(save: SaveObject): SaveObject {
  const demand = (save.demand ?? {}) as Record<string, unknown>;
  return { ...save, saveVersion: 7, demand: { ...demand, starts: { day: -1, n: 0 } } };
}

/**
 * Migration registry: migrations.get(n) upgrades a save from version n to n + 1, for n >= 6.
 * One line per migration, in version order.
 */
// prettier-ignore
export const migrations: ReadonlyMap<number, Migration> = new Map<number, Migration>([
  [6, addGrowthStarts],
  [7, migrate7to8],
  [8, migrate8to9],
  [9, migrate9to10],
  [10, migrate10to11],
  [11, migrate11to12],
  [12, migrate12to13],
  [13, migrate13to14],
  [14, migrate14to15],
  [15, migrate15to16],
]);

/**
 * Thrown for a save from before R1 (version under 6): a valley founded under the old rules, which
 * this version cannot open. The room and the title screen answer it with OLD_VALLEY.
 */
export class OldValleyError extends Error {
  readonly code = 'OLD_VALLEY' as const;
  constructor(readonly saveVersion: number) {
    super(
      `Founded under the old rules (save version ${saveVersion}); this version opens version ${OLDEST_SAVE_VERSION} and later.`,
    );
    this.name = 'OldValleyError';
  }
}

/** True when an error is the refusal of an old valley. */
export function isOldValley(err: unknown): err is OldValleyError {
  return err instanceof OldValleyError || (err as { code?: unknown } | null)?.code === 'OLD_VALLEY';
}

/** Runs the registry's migrations from the save's version up to SAVE_VERSION. */
export function migrateSave(
  save: SaveObject,
  registry: ReadonlyMap<number, Migration> = migrations,
): SaveObject {
  let current = save;
  while (current.saveVersion < SAVE_VERSION) {
    const step = registry.get(current.saveVersion);
    if (!step) throw new Error(`No migration from save version ${current.saveVersion}`);
    const next = step(current);
    if (next.saveVersion !== current.saveVersion + 1) {
      throw new Error(
        `Migration from ${current.saveVersion} must produce version ${current.saveVersion + 1}`,
      );
    }
    current = next;
  }
  return current;
}

/**
 * Checks a parsed save's version and brings it up to date: a save under OLDEST_SAVE_VERSION is an
 * old valley (OldValleyError), one newer than this game is refused, the rest migrate.
 */
export function checkSaveVersion(save: SaveObject): SaveObject {
  if (typeof save.saveVersion !== 'number' || !Number.isInteger(save.saveVersion)) {
    throw new Error('Not a City Qoti save: missing saveVersion');
  }
  if (save.saveVersion < OLDEST_SAVE_VERSION) throw new OldValleyError(save.saveVersion);
  if (save.saveVersion > SAVE_VERSION) {
    throw new Error(`Save version ${save.saveVersion} is newer than this game (${SAVE_VERSION})`);
  }
  return migrateSave(save);
}
