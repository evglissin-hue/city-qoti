// Sound spots (P7.0; docs/build/cycle-p7-voice-and-village.md, Sound in the engine). A client
// interface (docs/spec/31-parallel-development.md): additive changes only during the P7 wave.
//
// A layer publishes the sounds of what it draws (a cow in a field, a musician at the market, a door,
// the carolers) from the same seeded plan both seats share, and the audio engine (audio/spots.ts)
// pulls the spots within hearing every mix and plays them: positioned, by priority inside the
// voice cap, with a cooldown per key so nothing nags. Sound is per seat, so a position may differ a
// little between seats where motion runs on the local clock. Nothing here touches Web Audio: the
// render side only describes what is there.

/** One sound of a thing the player can see. */
export interface SoundSpot {
  /**
   * Unique across layers and stable while the thing is there, `${layer}:${thing}` (for example
   * 'animals:cow:812'): its voice, its cooldown and its fades follow the key.
   */
  key: string;
  /**
   * What it plays: a recorded track id (tracks.ts: a `spot` sound, a `moment` piece, a town
   * musician's `loop`), or a synthesized sound registered on the audio side (audio/spots.ts,
   * `registerSynthSound`, for example the town hall's chime).
   */
  sound: string;
  /** Where it is, in tiles. */
  x: number;
  z: number;
  /**
   * `loop`: plays while it is heard (bees at the hives, a musician's tune, the carolers' hum).
   * `once`: plays when it comes within hearing, and again only after `every` (a moment's piece).
   * `every`: a one-off repeated at random gaps of `every` seconds while it is heard (a cow, a dog).
   */
  play: 'loop' | 'once' | 'every';
  /** Seconds between plays of this key, [least, most]: for `every` (default [20, 60]) and `once` (default [60, 60]). */
  every?: readonly [number, number];
  /** Its level before distance, 0 to 1 (default 1). */
  gain?: number;
  /** Tiles it carries (default 18); silent past it. The street level hears less (P7A's near mix). */
  range?: number;
  /** The least it plays at anywhere within `range`, 0 to 1 (default 0): the chime is heard valley-wide, softly. */
  floor?: number;
  /** Live music: while it is the nearest music heard, the soundtrack gives way. One plays at a time. */
  music?: true;
  /** Behind walls: muffled and a little quieter. */
  indoor?: true;
  /** Played first inside the voice cap, higher first (default 0). */
  priority?: number;
}

/** Where the mix listens from. */
export interface SpotQuery {
  /** The camera's ground focus, in tiles. */
  x: number;
  z: number;
  /** The camera's yaw (radians) and distance (world units). */
  yaw: number;
  distance: number;
  /** The radius the mix listens over, in tiles: a provider may leave out spots beyond it. */
  radius: number;
  /** The audio clock's seconds, for providers that time a sound to the music (rarely needed). */
  now: number;
}

/** A layer's spots for a query. Called every mix (about twice a second): keep it cheap. */
export type SpotProvider = (q: SpotQuery) => readonly SoundSpot[];

const providers = new Map<string, SpotProvider>();

/**
 * Publishes a layer's spots under its id (one provider per id; a second replaces the first).
 * Returns the function that takes them down (call it when the layer is disposed).
 */
export function registerSoundSpots(id: string, provider: SpotProvider): () => void {
  providers.set(id, provider);
  return () => {
    if (providers.get(id) === provider) providers.delete(id);
  };
}

/** Every published spot within the query's radius, providers in id order (the audio side calls it). */
export function collectSoundSpots(q: SpotQuery): SoundSpot[] {
  const out: SoundSpot[] = [];
  const ids = [...providers.keys()].sort();
  const r2 = q.radius * q.radius;
  for (const id of ids) {
    for (const s of providers.get(id)!(q)) {
      const dx = s.x - q.x;
      const dz = s.z - q.z;
      const reach = Math.max(q.radius, s.floor ? (s.range ?? 18) : 0);
      if (dx * dx + dz * dz <= Math.max(r2, reach * reach)) out.push(s);
    }
  }
  return out;
}

/** The ids published now (tests and the debug hook). */
export function soundSpotProviders(): string[] {
  return [...providers.keys()].sort();
}
