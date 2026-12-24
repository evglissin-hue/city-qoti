// What the card says of a thing the two of them made (docs/spec/23-two-at-the-table.md, 8, Afterward): a plate
// says what it says, and somebody who was there has something to add; the oak on the green has a name.
import { duetById } from '@qoti/content';
import { greenOak, MAP_SIZE, treeStage, type DuetDone } from '@qoti/sim';
import type { Selection } from '../../input/context';
import { hash2 } from '../../render/coords';
import { plateDate, plateNames } from '../../render/duets/plate';
import type { Mirror } from '../../state/mirror';

export interface MadeTogether {
  title: string;
  lines: string[];
}

/** How the green's oak is getting on, by its stage. */
const GETTING_ON = [
  'It is the height of a door, and has a rail round it.',
  'It has put on a head and a half. The rail is still taller than most of it that matters.',
  'You could sit under it now, if you were not very tall.',
  'It is what everybody means when they say the tree.',
] as const;

/** Somebody of the town with a word to say of it, the same one whenever it is asked. */
function word(m: Mirror, row: DuetDone): string | null {
  const said = duetById.get(row.act)?.said ?? [];
  const folk = [...m.residents.values()].filter((r) => r.stage !== 'child').sort((a, b) => a.id - b.id);
  if (said.length === 0 || folk.length === 0) return null;
  const who = folk[Math.floor(hash2(row.tile, row.day, 31) * folk.length)]!;
  const line = said[Math.floor(hash2(row.day, row.tile, 37) * said.length)]!;
  return `"${line}" ${who.given} ${who.family}, who was there.`;
}

/** The card's words for a piece or a tree that takes two to make, or null for any other. */
export function madeTogether(m: Mirror, sel: Selection): MadeTogether | null {
  const done = m.duets.value?.done ?? [];
  if (done.length === 0) return null;
  if (sel.kind === 'tree') {
    const oak = greenOak({ duets: { done }, map: { tree: m.layers.tree } } as never);
    if (oak < 0 || oak !== sel.z * MAP_SIZE + sel.x) return null;
    const row = done.find((d) => d.act === 'oak')!;
    const names = plateNames(row, m.seats.value);
    return {
      title: "The green's oak",
      lines: [
        `Planted by ${names}. ${plateDate(row.day)}.`,
        GETTING_ON[treeStage(m.layers.tree[oak]!)] ?? '',
      ],
    };
  }
  if (sel.kind !== 'decor') return null;
  const row = done.find((d) => d.plaque === sel.id);
  if (row) {
    const def = duetById.get(row.act);
    const says = word(m, row);
    return {
      title: def?.name ?? 'A plate',
      lines: [
        `${def?.plaque ?? ''} ${plateNames(row, m.seats.value)}. ${plateDate(row.day)}.`.trim(),
        ...(says ? [says] : []),
      ],
    };
  }
  if (m.decor.get(sel.id)?.def !== 'oak-rail') return null;
  return { title: "The rail round the green's oak", lines: ['It keeps the goats off, and the builders.'] };
}
