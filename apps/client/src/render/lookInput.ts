// P9K: who a resident looks like, as one input for `residentLook` (@qoti/art). The figure in the
// valley and the portrait in the interface both build their look from this, so the two can never
// disagree about a face, a head of hair, a hat or a neckerchief. Pure: it reads the views it is given.
import type { ResidentLookInput } from '@qoti/art';
import {
  ResidentFlags,
  type BuildingView,
  type EntityId,
  type ResidentView,
  type StoryView,
} from '@qoti/sim';

/** What the look needs from the Mirror (the Mirror itself satisfies it). */
export interface LookSource {
  readonly buildings: ReadonlyMap<EntityId, Pick<BuildingView, 'def'>>;
  readonly stories: ReadonlyMap<string, Pick<StoryView, 'arc' | 'residentId'>>;
}

/** The resident fields the look reads. */
export type LookResident = Pick<
  ResidentView,
  'id' | 'given' | 'family' | 'species' | 'look' | 'stage' | 'tier' | 'jobId' | 'flags'
>;

/**
 * The family name a person's looks run in. It is the resident's own family name, which they keep
 * for life (a household's name changes when a couple marry and set up house as "Burrows-Quill", and
 * a face should not change at a wedding). A child of such a house carries the double name; they take
 * after its first half, so they look like one of their parents rather than like a stranger.
 */
export function lookFamily(family: string): string {
  const first = family.split('-')[0]?.trim();
  return first || family;
}

/** The arc of the story a resident is the character of, if any. */
function arcOf(src: LookSource, id: EntityId): string | undefined {
  for (const st of src.stories.values()) if (st.residentId === id) return st.arc;
  return undefined;
}

/** The `residentLook` input for a resident: their id, names, folk, look seed, stage, tier, trade and story. */
export function lookInput(src: LookSource, r: LookResident): ResidentLookInput {
  const job = r.jobId ? src.buildings.get(r.jobId)?.def : undefined;
  return {
    species: r.species,
    look: r.look,
    stage: r.stage,
    id: r.id,
    family: lookFamily(r.family),
    given: r.given,
    ...(r.tier && { tier: r.tier }),
    ...(job && { job }),
    ...(r.flags & ResidentFlags.story ? { story: arcOf(src, r.id) ?? true } : {}),
  };
}
