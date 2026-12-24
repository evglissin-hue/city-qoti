// Audio contract (C5G owns the engine behind it). docs/build/cycle-05g-audio.md. A client
// interface (docs/spec/31-parallel-development.md): additive changes only during the I3 wave.
// Sound never touches the sim: nothing in packages/sim imports this.

/**
 * Short sounds any track may ask for. C5G maps sim events to most cues itself; these are the ones
 * other tracks call directly. Add new ids at the end of their group.
 */
export type SoundCueId =
  // I3 seasons and the Watch
  | 'bell'
  | 'howl'
  | 'festival-cheer'
  // The festival's fireworks, played where each rocket is (`cueAt`)
  | 'firework-launch'
  | 'firework-thump'
  | 'firework-crackle'
  | 'raid-horn'
  | 'skates'
  | 'thunder'
  // Interface
  | 'place'
  | 'remove'
  | 'coins'
  | 'letter'
  | 'ping'
  | 'pattern'
  | 'achievement'
  | 'rank-up'
  | 'built'
  | 'emote'
  // The stamp on the card on the table (ui/table)
  | 'stamp'
  // The town meeting: a hand laid on the table, and the hall's stamp coming down
  | 'hand'
  | 'seal'
  // The card table: one up out of the hand, one put down, two piles across, a deal, the turn-over
  | 'card-deal'
  | 'card-down'
  | 'card-lift'
  | 'card-pass'
  | 'card-turn'
  // Things that take two. The raising: a rope come tight, the timber up a notch, the timber down again,
  // the note a heave is worth, everybody saying the word, the pegs going in
  | 'duet-heave'
  | 'duet-ho'
  | 'duet-pegs'
  | 'duet-rope'
  | 'duet-slip'
  | 'duet-timber'
  // The walk lit from both ends: a wick taking, the note a lamp is, a gust coming down the street, and a
  // flame it has had
  | 'duet-flame'
  | 'duet-lamp'
  | 'duet-out'
  | 'duet-wind'
  // Three bells low on the grass; and an oak going in: its leaves, a spadeful, a boot on the earth
  | 'duet-bell'
  | 'duet-rustle'
  | 'duet-spade'
  | 'duet-tread'
  // The riddle's board: a note pinned up, a face crossed out in pencil
  | 'pencil'
  | 'pin'
  // The valley's own night: the river, the wood and the hill, each at its hour, where it is (`cueAt`)
  | 'turn-hill'
  | 'turn-river'
  | 'turn-wood';

/** When the stamp lands, in seconds from the `seal` cue's start: the screen's own comes down on it. */
export const SEAL_LANDS = 0.42;

/**
 * The recorded fanfares, one for each big moment (docs/build/cycle-p7b-big-moments.md).
 * Add new ids in alphabetical order.
 */
export type StingerId = 'charter' | 'master' | 'pattern' | 'project' | 'rosette' | 'season';

/**
 * Why the music is lowered. The duck is a stack: each `duck(true, reason)` holds until its
 * own `duck(false, reason)`, and the music sits at the lowest level any held reason asks for (`live`
 * takes the soundtrack out altogether, over about 3 s). `card` is the default for callers that name none.
 */
export type DuckReason = 'card' | 'letter' | 'live' | 'raid' | 'rank-up' | 'stinger' | 'walk';

export interface AudioApi {
  /**
   * Plays a cue once (rate-limited by the engine), `up` semitones higher than it is written: a run of the
   * same note that climbs.
   */
  cue(id: SoundCueId, up?: number): void;
  /** Where the camera looks (tiles) and how far out (zoom distance), for ambience. */
  setFocus(x: number, z: number, zoom: number): void;
  /**
   * Lowers the music under letters, the rank-up and raids. `reason` (default 'card') joins the
   * duck stack, so two holders never end each other's duck early: release with the same reason.
   */
  duck(on: boolean, reason?: DuckReason): void;
  /**
   * Plays a moment's recorded fanfare with the music ducked, one at a time (a second waits
   * for the first). The moment's tuned synth cue plays instead when there is no recording yet, its
   * file failed, the music is muted, or the festival band is playing. Returns the seconds until it
   * ends, waiting included (0 when the cue played instead): a card may open when it ends.
   */
  stinger?(id: StingerId): number;
  /**
   * Plays a cue from a place in the world (tiles), quieter the farther the camera is from it and
   * panned to its side, `delay` seconds from now and `up` semitones higher than it is written. Fireworks use
   * it; the rate limit does not apply.
   */
  cueAt?(id: SoundCueId, x: number, z: number, delay?: number, up?: number): void;
}

/** The engine the client starts with until C5G lands: does nothing, quietly. */
export const silentAudio: AudioApi = {
  cue() {},
  setFocus() {},
  duck() {},
  cueAt() {},
  stinger: () => 0,
};

let current: AudioApi = silentAudio;

/** The audio engine in use. Call sites keep calling `audio().cue(...)`; C5G swaps the engine in. */
export function audio(): AudioApi {
  return current;
}

/** Installs the real engine (once the first user gesture allows sound). */
export function setAudio(engine: AudioApi): void {
  current = engine;
}
