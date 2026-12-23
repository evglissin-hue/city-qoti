// How the question is put when a command would cost a place what happened there. It says the place, says
// how much it keeps, writes each of them out, and says what the deed would do and nothing worse.
import { content } from '@qoti/content';
import type { Command, MemoriesAtStake } from '@qoti/sim';
import type { RemovalRequest } from './removal';

const COUNT = ['nothing', 'one thing', 'two things', 'three things', 'four things', 'five things'];

/** "three things": as many as the town would count out loud. */
export function thingsWord(n: number): string {
  return COUNT[n] ?? `${n} things`;
}

/** What is being done, for "{Move it} and they are gone" and the button that does it. */
function deedOf(cmds: readonly Command[]): { deed: string; ok: string } {
  const types = new Set(cmds.map((c) => c.t));
  if (types.has('plan.approve')) return { deed: 'Approve this plan', ok: 'Approve it anyway' };
  if (types.has('build.move') || types.has('decor.move')) return { deed: 'Move it', ok: 'Move it anyway' };
  if (types.has('build.remove') || types.has('decor.remove') || types.has('wall.remove'))
    return { deed: 'Take it down', ok: 'Take it down anyway' };
  if (types.has('build.setModule')) return { deed: 'Take the porch off', ok: 'Take it off anyway' };
  if (types.has('project.cancel')) return { deed: 'Call it off', ok: 'Call it off anyway' };
  if (types.has('road.paint')) return { deed: 'Pave it', ok: 'Pave it anyway' };
  if (types.has('road.remove')) return { deed: 'Take the road up', ok: 'Take it up anyway' };
  if (types.has('tree.remove')) return { deed: 'Fell it', ok: 'Fell it anyway' };
  if (types.has('field.paint') || types.has('field.remove')) return { deed: 'Plow it', ok: 'Plow it anyway' };
  if ([...types].some((t) => t.startsWith('terrain.'))) return { deed: 'Dig here', ok: 'Dig anyway' };
  if (types.has('tree.plant')) return { deed: 'Plant it here', ok: 'Plant it anyway' };
  return { deed: 'Build here', ok: 'Build anyway' };
}

/** "This bench", "This Lantern Walk": what stands there, as one would point at it. */
function pointed(p: MemoriesAtStake): string {
  const pattern = content.patternById.get(p.def)?.name;
  if (pattern) return `This ${pattern}`;
  const name = content.decorById.get(p.def)?.name ?? content.buildingById.get(p.def)?.name;
  return p.place.startsWith('porch:') ? 'This porch' : name ? `This ${name.toLowerCase()}` : 'This spot';
}

/** The question, with the memories themselves beside it for the card to write out. */
export function stakeQuestion(
  stake: readonly MemoriesAtStake[],
  cmds: readonly Command[],
  undoing = false,
): Omit<RemovalRequest, 'resolve'> {
  const { deed, ok } = undoing ? { deed: 'Undo it', ok: 'Undo it anyway' } : deedOf(cmds);
  const n = stake.reduce((sum, p) => sum + p.memories.length, 0);
  const one = stake.length === 1 ? stake[0]! : null;
  // What is put up near the spot before morning takes them on (`settleMemories`), so it is not gone yet.
  const gone = n === 1 ? 'it is gone by morning' : 'they are gone by morning';
  return {
    title: one
      ? `${pointed(one)} keeps ${thingsWord(n)} that happened here.`
      : `${thingsWord(n).charAt(0).toUpperCase()}${thingsWord(n).slice(1)} happened here.`,
    body: `${deed} and ${gone}. Somewhere to sit within two tiles of the spot, before then, would keep ${n === 1 ? 'it' : 'them'}.`,
    placeholder: null,
    ok,
    cancel: 'Leave it be',
    stake: [...stake],
  };
}
