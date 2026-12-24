// What a command would cost, asked before it is sent. It has to be right both ways: a tool that says
// nothing and takes a memory with it, and one that warns of a loss that never comes, are as bad as each
// other. So each answer here is held against what the same command then really does.
import { describe, expect, it } from 'vitest';
import { commandHandlers } from '../../src/commands';
import { MAP_SIZE } from '../../src/constants';
import type { Command, WorldState } from '../../src/contracts';
import { hostPlaceId } from '../../src/state/evenings';
import { hashState } from '../../src/state/hash';
import { COSTLY_COMMANDS, memoriesAtStake } from '../../src/systems/keepsakes/stake';
import { placeIndex } from '../../src/systems/places';
import { run } from '../helpers';
import { bench, benchPlace, everywhere, fp, happened, hourPass, put, rememberingVillage } from './kit';

/** What the guard says, checked against sending the commands and letting the next half hour strike. */
function asked(s: WorldState, ...cmds: Command[]): string[] {
  const before = hashState(s);
  const stake = memoriesAtStake(s, 0, cmds);
  expect(hashState(s)).toBe(before);
  const said = stake.flatMap((p) => p.memories.map((m) => m.kind)).sort();
  const waiting = everywhere(s).waiting.length;
  for (const cmd of cmds) run(s, cmd, 0, s.lastTurn + 1);
  hourPass(s);
  const lost = everywhere(s)
    .waiting.map((w) => w.split(' ')[1]!)
    .sort();
  expect(said).toEqual(lost.slice(waiting));
  return said;
}

function remembered() {
  const s = rememberingVillage();
  const id = bench(s, 50, 58);
  happened(s, benchPlace(id));
  happened(s, benchPlace(id), 'tea');
  return { s, id };
}

const move = (id: number, x: number, z: number): Command => ({
  t: 'decor.move',
  id,
  fx: fp(x),
  fz: fp(z),
  rot: 0,
});

/** Commands that move nothing, take down nothing and build on nothing. */
const HARMLESS = [
  'agreement.',
  'bandit.decide',
  'build.customize',
  'build.pinRecipe',
  'build.setPaused',
  'build.setPriority',
  'carrier.',
  'charter.',
  'commission.',
  'decor.place',
  'decor.placeRun',
  'district.',
  'duet.',
  'festival.',
  'gate.set',
  'gathering.host',
  'guide.',
  'hand.',
  'ledger.',
  'loan.',
  'meeting.',
  'note.',
  'place.',
  'plan.add',
  'plan.comment',
  'plan.edit',
  'plan.remove',
  'plan.seen',
  'project.workDay',
  'request.',
  'riddle.',
  'road.rename',
  'road.setEvening',
  'season.',
  'seat.',
  'sys.',
  'table.',
  'time.',
  'turnOut.call',
  'valley.',
  'walk.',
  'watch.',
  'zone.',
];

describe('the commands a guard asks about', () => {
  it('are every one that can take away what holds a spot, and no others', () => {
    for (const { type } of commandHandlers) {
      const harmless = HARMLESS.some((h) => (h.endsWith('.') ? type.startsWith(h) : type === h));
      expect([type, COSTLY_COMMANDS.has(type)]).toEqual([type, !harmless]);
    }
  });
});

describe('what a command would cost', () => {
  it('is nothing in a valley that has nothing to remember, or for a command that leaves it be', () => {
    const s = rememberingVillage();
    const id = bench(s, 50, 58);
    expect(asked(s, { t: 'decor.remove', ids: [id] })).toEqual([]);
    const r = remembered();
    expect(asked(r.s, { t: 'road.paint', kind: 'lane', tiles: [[52, 58]] })).toEqual([]);
    expect(asked(r.s, move(r.id, 51, 59))).toEqual([]);
  });

  it('is all of it for a bench taken up, or moved further than its spot', () => {
    const a = remembered();
    expect(asked(a.s, move(a.id, 54, 58))).toEqual(['picnic', 'tea']);
    const b = remembered();
    const [place] = memoriesAtStake(b.s, 0, [{ t: 'decor.remove', ids: [b.id] }]);
    expect(place).toMatchObject({
      place: benchPlace(b.id),
      def: 'bench',
      name: 'the bench at the edge of town',
    });
    expect(asked(b.s, { t: 'decor.remove', ids: [b.id] })).toEqual(['picnic', 'tea']);
  });

  it('is nothing when a bench beside it holds the spot, or a refused command would have cost it', () => {
    const { s, id } = remembered();
    bench(s, 52, 59);
    expect(asked(s, { t: 'decor.remove', ids: [id] })).toEqual([]);
    const r = remembered();
    // The river: nobody sets a bench down in it.
    expect(asked(r.s, move(r.id, 100, 58))).toEqual([]);
  });

  it('is a building’s too, wherever it is moved', () => {
    const s = rememberingVillage();
    const well = s.buildings.find((b) => b.def === 'well' && b.z === 72)!;
    happened(s, hostPlaceId(well.id));
    expect(asked(s, { t: 'build.move', id: well.id, x: 61, z: 73, rot: 0 })).toEqual([]);
    expect(asked(s, { t: 'build.remove', ids: [well.id] })).toEqual(['picnic']);
  });

  it('knows what breaks a pattern, and that its benches keep their own', () => {
    // A walk under lanterns, with nowhere on it to sit: a missing lantern in the middle ends it.
    const s = rememberingVillage();
    const lamps = [55, 58, 61, 64, 67].map((z) => put(s, 'lantern', 65, z));
    hourPass(s);
    const walk = placeIndex(s).places.find((p) => p.def === 'lantern-walk')!;
    happened(s, walk.id);
    expect(memoriesAtStake(s, 0, [{ t: 'decor.remove', ids: [lamps[2]!] }]).length).toBe(1);
    // One at the end is no loss: the walk is shorter and goes on.
    expect(asked(s, { t: 'decor.remove', ids: [lamps[4]!] })).toEqual([]);
    expect(
      asked(s, {
        t: 'road.remove',
        tiles: [
          [64, 60],
          [64, 61],
          [64, 62],
        ],
      }),
    ).toEqual(['picnic']);
  });

  it('is asked of a plan before it is approved, all of it at once', () => {
    const { s, id } = remembered();
    const other = bench(s, 50, 66);
    happened(s, benchPlace(other), 'raid-turned', [s.residents[0]!.id, s.residents[1]!.id], { n: 6 });
    run(
      s,
      {
        t: 'plan.add',
        name: 'A straight road',
        items: [
          { cmd: { t: 'decor.remove', ids: [id, other] } },
          { cmd: { t: 'road.paint', kind: 'lane', tiles: [[50, 58]] } },
        ],
      },
      0,
      s.lastTurn + 1,
    );
    const plan = s.plans[s.plans.length - 1]!;
    expect(asked(s, { t: 'plan.approve', id: plan.id })).toEqual(['picnic', 'raid-turned', 'tea']);
    expect(s.map.road[58 * MAP_SIZE + 50]).toBeGreaterThan(0);
  });
});
