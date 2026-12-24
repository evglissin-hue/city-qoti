// What the two of them made together is never lost by the way (docs/spec/23-two-at-the-table.md, 8, Afterward):
// a tool that would fell the oak on the green, take the rail from round it or take up one of the plates is
// asked about once, with what is on the plate read out. Every command of this seat's passes here on its way.
import { duetById } from '@qoti/content';
import { greenOak, MAP_SIZE, type Command, type DuetDone } from '@qoti/sim';
import { askRemoval, type RemovalRequest } from '../input/removal';
import { plateDate, plateNames } from '../render/duets/plate';
import type { Mirror } from '../state/mirror';

export interface Dear {
  what: 'oak' | 'rail' | 'plate';
  row: DuetDone;
}

/** What a command would take away that takes two to make, or null. */
export function dearIn(m: Mirror, cmd: Command): Dear | null {
  const done = m.duets.value?.done ?? [];
  if (done.length === 0) return null;
  if (cmd.t === 'tree.remove') {
    const oak = greenOak({ duets: { done }, map: { tree: m.layers.tree } } as never);
    if (oak < 0 || !cmd.tiles.some(([x, z]) => z * MAP_SIZE + x === oak)) return null;
    return { what: 'oak', row: done.find((d) => d.act === 'oak')! };
  }
  if (cmd.t !== 'decor.remove') return null;
  for (const id of cmd.ids) {
    const row = done.find((d) => d.plaque === id);
    if (row) return { what: 'plate', row };
    if (m.decor.get(id)?.def === 'oak-rail') {
      const oak = done.find((d) => d.act === 'oak');
      if (oak) return { what: 'rail', row: oak };
    }
  }
  return null;
}

/** The question. */
export function dearQuestion(m: Mirror, { what, row }: Dear): Omit<RemovalRequest, 'resolve'> {
  const names = plateNames(row, m.seats.value);
  const when = plateDate(row.day);
  if (what === 'oak')
    return {
      title: `This is the green's oak. ${names} planted it.`,
      body: `${when}, it says on the plate. It is meant to be here when all of this is something else. Fell it?`,
      placeholder: 'Why? (nobody has to say)',
      ok: 'Fell it',
      cancel: 'Leave it standing',
    };
  if (what === 'rail')
    return {
      title: `That is the rail round the oak ${names} planted.`,
      body: 'It keeps the goats off, and the builders. Take it up?',
      placeholder: 'Why? (nobody has to say)',
      ok: 'Take it up',
      cancel: 'Leave it',
    };
  return {
    title: `${duetById.get(row.act)?.plaque ?? ''} ${names}.`.trim(),
    body: `${when}. So it says on the plate. It can be moved instead, if it is in the way. Take it down?`,
    placeholder: 'Why? (nobody has to say)',
    ok: 'Take it down',
    cancel: 'Leave it',
  };
}

const sure = new WeakSet<Command>();

/**
 * Whether a command waits on an answer: then it has been asked about, and `send` is called with it if the
 * answer is yes. One that was answered goes straight through.
 */
export function asksFirst(m: Mirror, cmd: Command, send: (cmd: Command) => void): boolean {
  if (sure.has(cmd)) return false;
  const dear = dearIn(m, cmd);
  if (!dear) return false;
  void askRemoval(dearQuestion(m, dear)).then((answer) => {
    if (answer === null) return;
    sure.add(cmd);
    send(cmd);
  });
  return true;
}
