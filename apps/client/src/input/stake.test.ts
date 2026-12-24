// The gate every command passes on its way out: what it holds, what it asks, and that a gesture goes or
// stays as one.
import { MAP_SIZE, type Command, type MemoriesAtStake, type PlaceView } from '@qoti/sim';
import { afterEach, describe, expect, it } from 'vitest';
import type { Mirror } from '../state/mirror';
import { removalRequest, removeWithCare } from './removal';
import { MemoryGate, nearMemories } from './stake';

const tile = (x: number, z: number) => z * MAP_SIZE + x;
const picnic = { kind: 'picnic', day: 20, who: [], text: 'A picnic, and a pie.', tile: tile(50, 58) };
const tea = { kind: 'tea', day: 21, who: [], text: 'Tea, out of a jug.', tile: tile(50, 58) };
const bench: MemoriesAtStake = {
  place: 'seats:7',
  name: 'the bench by the Underbank cottage',
  def: 'bench',
  memories: [picnic, tea],
};

/** A town with one bench that remembers, at (50, 58), and a green beside it that does not. */
function mirror(plans: [number, { items: { cmd: Command }[] }][] = []): Mirror {
  const place = (id: string, member: number, x: number, z: number, memories?: PlaceView['memories']) =>
    [id, { id, members: [member], tiles: [tile(x, z)], memories }] as unknown as [string, PlaceView];
  return {
    places: new Map([place('seats:7', 7, 50, 58, [picnic, tea]), place('seats:9', 9, 80, 80)]),
    plans: new Map(plans),
    project: { value: null },
    seats: {
      value: [
        { seat: 0, name: 'Ada' },
        { seat: 1, name: 'Bo' },
      ],
    },
  } as unknown as Mirror;
}

const remove = (id: number): Command => ({ t: 'decor.remove', ids: [id] });
const road = (x: number, z: number): Command => ({ t: 'road.paint', kind: 'lane', tiles: [[x, z]] });
const settled = () => new Promise((r) => setTimeout(r, 0));

function gate(stake: MemoriesAtStake[] | Error = [bench]) {
  const sent: Command[] = [];
  const asked: Command[][] = [];
  const g = new MemoryGate({
    mirror: mirror(),
    stake: (cmds) => {
      asked.push(cmds);
      return stake instanceof Error ? Promise.reject(stake) : Promise.resolve(stake);
    },
    send: (cmd) => void sent.push(cmd),
  });
  /** As the session does it. */
  const submit = (cmd: Command) => {
    if (!g.holds(cmd, true)) sent.push(cmd);
  };
  return { sent, asked, submit };
}

afterEach(() => removalRequest.value?.resolve(null));

describe('what comes near a place that remembers', () => {
  it('is its own piece, its ground and a few tiles round it, and whatever a plan holds of those', () => {
    const m = mirror([
      [4, { items: [{ cmd: { t: 'note.pin', x: 50, z: 58, text: 'x' } }, { cmd: road(51, 59) }] }],
    ]);
    expect(nearMemories(m, [remove(7)])).toBe(true);
    expect(nearMemories(m, [remove(9)])).toBe(false);
    expect(nearMemories(m, [road(53, 58)])).toBe(true);
    expect(nearMemories(m, [road(60, 58)])).toBe(false);
    expect(nearMemories(m, [{ t: 'plan.approve', id: 4 }])).toBe(true);
    expect(nearMemories(m, [{ t: 'plan.approve', id: 5 }])).toBe(false);
    expect(nearMemories(m, [{ t: 'build.place', def: 'cottage', x: 45, z: 58, rot: 0 }])).toBe(true);
    // Flowers by a bench take nothing from it.
    expect(nearMemories(m, [{ t: 'decor.place', def: 'flowers', fx: 50 * 256, fz: 58 * 256, rot: 0 }])).toBe(
      false,
    );
  });
});

describe('the gate', () => {
  it('lets everything by that comes near nothing, in the same breath', () => {
    const { sent, asked, submit } = gate();
    submit(remove(9));
    submit({ t: 'time.setSpeed', speed: 1 });
    expect(sent.length).toBe(2);
    expect(asked).toEqual([]);
  });

  it('sends on what costs nothing without a word', async () => {
    const { sent, asked, submit } = gate([]);
    submit(remove(7));
    expect(sent).toEqual([]);
    await settled();
    expect(asked).toEqual([[remove(7)]]);
    expect(removalRequest.value).toBeNull();
    expect(sent).toEqual([remove(7)]);
  });

  it('asks once for a gesture of many, with everything written out, and drops or sends all of it', async () => {
    const { sent, asked, submit } = gate();
    submit(remove(7));
    submit(road(50, 58));
    submit(road(90, 90));
    await settled();
    expect(asked.length).toBe(1);
    const ask = removalRequest.value!;
    expect(ask.title).toBe('This bench keeps two things that happened here.');
    expect(ask.body).toMatch(/^Take it down and they are gone by morning\./);
    expect(ask.stake).toEqual([bench]);
    expect([ask.cancel, ask.ok, ask.placeholder]).toEqual(['Leave it be', 'Take it down anyway', null]);
    ask.resolve(null);
    await settled();
    expect(sent).toEqual([]);

    submit(road(50, 58));
    await settled();
    expect(removalRequest.value!.ok).toBe('Pave it anyway');
    removalRequest.value!.resolve('');
    await settled();
    expect(sent).toEqual([road(50, 58)]);
    // And the gate stands open again.
    submit(road(90, 90));
    expect(sent.length).toBe(2);
  });

  it('keeps a town moving when the sim has no answer', async () => {
    const { sent, submit } = gate(new Error('busy'));
    submit(remove(7));
    await settled();
    expect(sent).toEqual([remove(7)]);
  });
});

describe('a partner’s bench where something happened', () => {
  const piece = { builtBy: 1 as const, handmade: true, thing: 'bench', x: 50, z: 58 };

  it('is one question, with the reason for them and the memories for you, and goes by the gate', async () => {
    const sent: Command[] = [];
    const sure: Command[] = [];
    const done = removeWithCare(
      {
        mirror: mirror(),
        seat: 0,
        submit: (c) => sent.push(c),
        submitSure: (c) => sure.push(c),
        stakes: () => Promise.resolve([bench]),
      },
      piece,
      remove(7),
    );
    await settled();
    const ask = removalRequest.value!;
    expect(ask.title).toBe('Bo placed this bench by hand. This bench keeps two things that happened here.');
    expect(ask.placeholder).not.toBeNull();
    expect(ask.stake).toEqual([bench]);
    expect(ask.ok).toBe('Take it down anyway');
    ask.resolve('the lane has to go somewhere');
    await expect(done).resolves.toBe(true);
    expect(sure).toEqual([remove(7)]);
    expect(sent).toMatchObject([{ t: 'note.pin' }]);
  });
});
