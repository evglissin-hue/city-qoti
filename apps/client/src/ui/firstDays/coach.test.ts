// What the card asks for now: which turn a task is at is read from the valley, so it follows whoever does it out of
// order, does it all at once, or comes back tomorrow; what the town is seeing to is left to the town.
import { content } from '@qoti/content';
import {
  buildView,
  canPlaceBuilding,
  LEAN_IDS,
  Road,
  TICKS_PER_HOUR,
  type FirstAskView,
  type Rot4,
  type BuildingView,
  type GuideTaskView,
  type LeanId,
  type WishView,
} from '@qoti/sim';
import { beforeEach, describe, expect, it } from 'vitest';
import { Mirror } from '../../state/mirror';
import { guideList } from '../guide';
import { firstMorning } from './byTheCard';
import { nearHouse, stretchFor } from './chalk';
import { coachNow, lensFor, onTheWay, turnOf, type Hands } from './coach';

const FREE: Hands = { lens: 'ledger', tool: 'inspect', panel: null, paused: false };

let m: Mirror;
let list: GuideTaskView[];
function open(lean?: LeanId): void {
  m = new Mirror();
  m.load(buildView(firstMorning(lean).state));
  list = guideList(m.guide.value!);
}
const asker = (lens: 'hearth' | 'ledger'): FirstAskView => m.guide.value!.asks!.find((a) => a.lens === lens)!;
/** Whoever asked has what they asked for, and the task is ticked. */
function had(lens: 'hearth' | 'ledger'): void {
  const g = m.guide.value!;
  const a = asker(lens);
  m.guide.value = { ...g, asks: g.asks!.map((x) => (x === a ? { ...x, at: [60, 60] } : x)) };
  list = list.map((t) => (t.id === a.task ? { ...t, done: true } : t));
}
beforeEach(() => open());

const task = (id: string): GuideTaskView => list.find((t) => t.id === id)!;
const words = (id: string) => content.guide.steps.find((s) => s.id === id)!.coach!;

/** Tells the mirror that something stands where the chalk is, or a road, or a brush. */
function change(events: unknown[], layers: [string, [number, number][], number][] = []): void {
  m.apply({
    events,
    patches: layers.flatMap(([layer, tiles, v]) =>
      tiles.map(([x, z]) => ({
        layer,
        rect: [x, z, x, z],
        data: layer === 'occupant' || layer === 'lot' ? new Int32Array([v]) : new Uint8Array([v]),
      })),
    ),
  } as unknown as Parameters<Mirror['apply']>[0]);
}

function build(def: string, at: { x: number; z: number; rot: number }, stage: BuildingView['stage']): void {
  const some = [...m.buildings.values()][0]!;
  change([{ e: 'building.added', b: { ...some, id: 9000, def, ...at, stage, lot: undefined } }]);
}

describe('a turn', () => {
  it('goes from taking a thing up, to using it, to a lane for its door, to leaving it to the town', () => {
    const t = task('timber');
    const say = words('timber');
    expect(turnOf(m, t, FREE)).toMatchObject({
      kind: 'take',
      say: say.take,
      targets: ['variant-foresters-lodge', 'group-specialized', 'tool-building'],
    });
    const holding = { ...FREE, tool: 'building', variant: 'foresters-lodge' };
    const use = turnOf(m, t, holding);
    expect(use).toMatchObject({ kind: 'use', say: say.use, targets: [] });
    const site = use.chalk as unknown as { x: number; z: number; rot: number };
    // Out of the way of the road, so that it wants a lane.
    const far = { ...site, x: site.x, z: site.z };
    build('foresters-lodge', far, 'construction');
    const next = turnOf(m, t, holding);
    if (next.kind === 'join') {
      expect(next.say).toBe(say.join);
      expect(next.paces).toBe(next.chalk!.tiles.length);
      expect(next.take).toEqual({ tool: 'lane' });
      change([], [['road', next.chalk!.tiles, Road.lane]]);
    }
    expect(turnOf(m, t, FREE)).toMatchObject({ kind: 'wait', say: say.wait, targets: [] });
    build('foresters-lodge', far, 'built');
    expect(turnOf(m, t, FREE).kind).toBe('done');
  });

  it('leads over to the other lens first, when that is where the thing lives', () => {
    expect(turnOf(m, task('first-path'), FREE).targets).toEqual(['lens-hearth']);
    expect(turnOf(m, task('first-path'), { ...FREE, lens: 'hearth' }).targets).toEqual(['tool-path']);
    expect(turnOf(m, task('first-homes'), { ...FREE, lens: 'hearth' }).targets).toEqual(['lens-ledger']);
    expect(lensFor({ tool: 'building', variant: 'fishery' })).toBe('ledger');
    expect(lensFor({ panel: 'wishes' })).toBe('hearth');
  });

  it('takes anything that would do as well for the thing itself', () => {
    const hearth = { ...FREE, lens: 'hearth' } as const;
    // A bench is what they asked for, and a log is not one.
    expect(turnOf(m, task('first-wish'), { ...hearth, tool: 'decor', variant: 'bench' }).kind).toBe('use');
    expect(turnOf(m, task('first-wish'), { ...hearth, tool: 'decor', variant: 'log-seat' }).kind).toBe(
      'take',
    );
    // The first work can be any work.
    expect(turnOf(m, task('lane-to-gate'), { ...FREE, tool: 'building', variant: 'quarry' }).kind).toBe(
      'use',
    );
    expect(turnOf(m, task('lane-to-gate'), { ...FREE, tool: 'building', variant: 'well' }).kind).toBe('take');
    // To the surveyor a seat is a seat.
    open('plain');
    expect(turnOf(m, task('first-seat'), { ...hearth, tool: 'decor', variant: 'log-seat' }).kind).toBe('use');
    expect(turnOf(m, task('first-seat'), { ...hearth, tool: 'decor', variant: 'lantern' }).kind).toBe('take');
  });

  it('waits for a first work to be chosen, and chalks the site of whichever it is', () => {
    const t = task('lane-to-gate');
    // The shelf opens with a stall held out: nobody chose that, and no stall stands where a fishery would.
    const opened = turnOf(m, t, { ...FREE, tool: 'building', variant: 'market-stall' });
    expect(opened).toMatchObject({ kind: 'take', take: { variant: 'fishery' } });
    expect(opened.targets[0]).toBe('variant-fishery');
    const sites = ['fishery', 'quarry', 'foresters-lodge'].map((variant) => {
      const turn = turnOf(m, t, { ...FREE, tool: 'building', variant });
      expect(turn.kind, variant).toBe('use');
      const def = content.buildingById.get(variant)!;
      const site = turn.chalk as unknown as { x: number; z: number; rot: Rot4 };
      expect(canPlaceBuilding(m, def, site.x, site.z, site.rot).ok, variant).toBe(true);
      expect(turn.chalk!.tiles, variant).toHaveLength(def.size[0] * def.size[1]);
      return `${site.x},${site.z}`;
    });
    expect(new Set(sites).size).toBe(3);
  });

  it('counts as the valley has it, or as the simulation last said where that is further', () => {
    const t = task('first-path');
    const way = turnOf(m, t, FREE).chalk!.tiles;
    expect(turnOf(m, t, FREE).count).toEqual([0, 6]);
    change([], [['road', way.slice(0, 4), Road.path]]);
    expect(turnOf(m, t, FREE).count).toEqual([4, 6]);
    change([], [['road', way, Road.path]]);
    expect(turnOf(m, t, FREE)).toMatchObject({ kind: 'done', count: [6, 6] });
    open('works');
    expect(turnOf(m, { ...task('works-trees'), count: [2, 4] }, FREE).count).toEqual([2, 4]);
  });

  it('has something wanted, something to say, and somewhere to point, in every kind of valley', () => {
    for (const lean of [undefined, ...LEAN_IDS]) {
      open(lean);
      for (const t of list) {
        const turn = turnOf(m, t, { ...FREE, lens: t.lens === 'hearth' ? 'hearth' : 'ledger' });
        expect(turn.want.length, `${lean}: ${t.id}`).toBeGreaterThan(10);
        expect(turn.say.length, `${lean}: ${t.id}`).toBeGreaterThan(10);
        if (turn.kind === 'take') expect(turn.say, `${lean}: ${t.id}`).not.toBe(turn.want);
        if (turn.kind !== 'take') continue;
        expect(turn.targets.length, `${lean}: ${t.id}`).toBeGreaterThan(0);
        expect(turn.targets[0], `${lean}: ${t.id}`).not.toMatch(/^lens-/);
        expect(turn.chalk, `${lean}: ${t.id}`).toBeTruthy();
      }
    }
  });
});

describe('what a family asked for', () => {
  it('is wanted in their own words, and done as the surveyor would have it done', () => {
    const a = asker('hearth');
    const turn = turnOf(m, task('first-wish'), { ...FREE, lens: 'hearth' });
    expect(turn).toMatchObject({ kind: 'take', want: a.said, say: words('first-seat').take });
    expect(turn.ask).toEqual(a);
    expect(turn.take).toEqual({ tool: 'decor', variant: 'bench' });
    // By their own front door, and nowhere else.
    const home = m.buildings.get(a.homeId)!;
    const near = nearHouse(home, 4);
    expect(near(...turn.chalk!.pin)).toBe(true);
    const held = turnOf(m, task('first-wish'), { ...FREE, lens: 'hearth', tool: 'decor', variant: 'bench' });
    expect(held.say).toMatch(/front door/);
    // The other one asks for the first of the Ledger's.
    const work = turnOf(m, task('lane-to-gate'), FREE);
    expect(work).toMatchObject({ want: asker('ledger').said, say: words('lane-to-gate').take });
  });

  it('is a tree by the window where that is what they asked for, and a way to the water by the river', () => {
    open('plain');
    const tree = turnOf(m, task('first-wish'), { ...FREE, lens: 'hearth' });
    expect(tree.take).toEqual({ tool: 'tree' });
    expect(nearHouse(m.buildings.get(asker('hearth').homeId)!, 4)(...tree.chalk!.pin)).toBe(true);
    open('river');
    const way = turnOf(m, task('first-wish'), { ...FREE, lens: 'hearth' });
    expect(way.take).toEqual({ tool: 'path' });
    expect(way.paces).toBe(way.chalk!.tiles.length);
  });

  it('is nobody’s once they have it, and the surveyor has a list of his own', () => {
    had('hearth');
    had('ledger');
    const now = coachNow(m, list, FREE)!;
    expect(now.task.id).toBe('first-path');
    expect(now.turn.ask).toBeUndefined();
    expect(now.turn.want).toBe(words('first-path').want);
  });
});

describe('the first evening', () => {
  const at = (hour: number) => void (m.tick.value = (hour - 6) * TICKS_PER_HOUR);

  it('comes at five, before anything else, for whoever has their hands free', () => {
    had('hearth');
    at(16.9);
    expect(coachNow(m, list, FREE)!.task.id).toBe('lane-to-gate');
    at(17);
    const now = coachNow(m, list, FREE)!;
    expect(now.turn).toMatchObject({
      kind: 'go',
      take: { follow: asker('hearth').residentId },
      say: words('first-evening').use,
      targets: [],
    });
    expect(now.turn.ask!.name).toBe(asker('hearth').name);
    // Whoever is drawing a lane is let finish it, and whoever has been told has been told.
    const lane = { ...FREE, tool: 'building', variant: 'fishery' };
    expect(coachNow(m, list, lane, null, undefined, 'lane-to-gate')!.task.id).toBe('lane-to-gate');
    expect(coachNow(m, list, FREE, null, new Set(['first-evening']))!.task.id).toBe('lane-to-gate');
    at(22);
    expect(coachNow(m, list, FREE)!.task.id).toBe('lane-to-gate');
  });

  it('is nothing to go out for while nobody has anything to go to', () => {
    at(18);
    expect(coachNow(m, list, FREE)!.task.id).toBe('first-wish');
  });
});

describe('a building nobody can lay a lane to', () => {
  it('is left where it stands, and the next one goes somewhere better', () => {
    open('river');
    const t = task('river-fishery');
    const holding = { ...FREE, tool: 'building', variant: 'fishery' };
    const site = turnOf(m, t, holding).chalk as unknown as { x: number; z: number; rot: Rot4 };
    build('fishery', site, 'built');
    expect(['join', 'done']).toContain(turnOf(m, t, holding).kind);
    // Somebody builds all the way round it.
    const ring: [number, number][] = [];
    for (let z = site.z - 1; z <= site.z + 2; z++)
      for (let x = site.x - 1; x <= site.x + 2; x++)
        if (x < site.x || x > site.x + 1 || z < site.z || z > site.z + 1) ring.push([x, z]);
    change([], [['occupant', ring, 9001]]);
    const next = turnOf(m, t, holding);
    expect(next.kind).toBe('use');
    expect(next.chalk).toMatchObject({ x: expect.any(Number) });
    expect(next.chalk).not.toMatchObject({ x: site.x, z: site.z });
  });
});

describe('the one thing it asks for', () => {
  it('is not one that looks done from here and is never ticked', () => {
    had('hearth');
    had('ledger');
    change([], [['road', turnOf(m, task('first-path'), FREE).chalk!.tiles, Road.path]]);
    expect(coachNow(m, list, FREE)).toMatchObject({ task: { id: 'first-path' }, turn: { kind: 'done' } });
    const on = coachNow(m, list, FREE, null, new Set(['first-path']))!;
    expect(on.task.id).not.toBe('first-path');
    expect(on.turn.kind).toBe('take');
  });

  it('is the first on the list that wants somebody, with what the town is seeing to under it', () => {
    expect(coachNow(m, list, FREE)!.task.id).toBe('first-wish');
    had('hearth');
    expect(coachNow(m, list, FREE)!.task.id).toBe('lane-to-gate');
    had('ledger');
    list = list.map((t) => (t.id === 'first-path' ? { ...t, done: true } : t));
    expect(coachNow(m, list, FREE)!.task.id).toBe('first-homes');
    // The brush has been down the lane: until the town has been round nobody can say whether that will do.
    const homes = content.zoneById.get('homes-low')!.layerValue;
    const strip = stretchFor(m, { deep: 3, long: 8, least: 4 })!.tiles;
    change([], [['zone', strip, homes]]);
    list = list.map((t) => (t.id === 'first-homes' ? { ...t, count: [1, 2] } : t));
    const now = coachNow(m, list, FREE)!;
    expect(now.task.id).toBe('first-flowers');
    expect(now.underWay).toEqual([{ task: task('first-homes'), count: [1, 2] }]);
    // Whoever would rather look at that one may.
    expect(coachNow(m, list, FREE, 'first-homes')!.turn).toMatchObject({ kind: 'wait', count: [1, 2] });
  });

  it('asks for a second stretch where the first came to too few plots, once the town has been round', () => {
    had('hearth');
    had('ledger');
    list = list.map((t) => (t.id === 'first-path' ? { ...t, done: true } : t));
    const homes = content.zoneById.get('homes-low')!.layerValue;
    const kind = () => coachNow(m, list, FREE, 'first-homes')!.turn.kind;
    expect(kind()).toBe('take');
    m.tick.value = 40;
    change([], [['zone', stretchFor(m, { deep: 3, long: 8, least: 4 })!.tiles, homes]]);
    expect(kind()).toBe('wait');
    const lot = { x: 50, z: 50, w: 3, d: 3, zone: 'homes-low', kind: 'street' };
    m.lots.set(1, { ...lot, id: 1 } as never);
    m.tick.value = 120;
    m.villageRevision.value++;
    // One plot, and two are wanted.
    expect(kind()).toBe('take');
    m.lots.set(2, { ...lot, id: 2, x: 54 } as never);
    expect(kind()).toBe('wait');
    // Two that no planks are ever brought to are none.
    m.demand.value = {
      bars: [{ kind: 'homes', value: 50, lit: true, reasons: [{ code: 'outOfReach' }], why: [''] }],
    } as never;
    expect(kind()).toBe('take');
  });

  it('leaves wishes for the day somebody has one, in a valley where nobody asked', () => {
    m.guide.value = { ...m.guide.value!, asks: [] };
    list = list.map((t) => (t.id === 'first-wish' ? t : { ...t, done: true }));
    m.wishes.clear();
    const early = coachNow(m, list, { ...FREE, lens: 'hearth' })!;
    expect(early.turn).toMatchObject({ kind: 'wait', say: words('first-wish').wait });
    m.wishes.set(1, { id: 1 } as unknown as WishView);
    const later = coachNow(m, list, { ...FREE, lens: 'hearth' })!;
    expect(later.turn).toMatchObject({ kind: 'take', targets: ['book-wishes', 'books'] });
    expect(coachNow(m, list, { ...FREE, lens: 'hearth', panel: 'wishes' })!.turn.kind).toBe('use');
  });

  it('is nothing once everything is ticked', () => {
    expect(
      coachNow(
        m,
        list.map((t) => ({ ...t, done: true })),
        FREE,
      ),
    ).toBeNull();
  });
});

describe('what is in hand', () => {
  it('is on the way when it is of the same shelf, and somebody else’s business otherwise', () => {
    const turn = turnOf(m, task('timber'), FREE);
    for (const tool of ['inspect', 'building', 'zone'])
      expect(onTheWay({ ...FREE, tool }, turn), tool).toBe(true);
    for (const tool of ['lane', 'erase', 'path']) expect(onTheWay({ ...FREE, tool }, turn), tool).toBe(false);
    const flowers = turnOf(m, task('first-flowers'), { ...FREE, lens: 'hearth' });
    expect(onTheWay({ ...FREE, tool: 'tree' }, flowers)).toBe(true);
    expect(onTheWay({ ...FREE, tool: 'decor' }, flowers)).toBe(false);
  });
});
