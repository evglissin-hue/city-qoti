// What the card asks for now: which turn a task is at is read from the valley, so it follows whoever does it out of
// order, does it all at once, or comes back tomorrow; what the town is seeing to is left to the town.
import { content } from '@qoti/content';
import {
  buildView,
  canPlaceBuilding,
  createValley,
  defaultSettings,
  LEAN_IDS,
  Road,
  type Rot4,
  type BuildingView,
  type GuideTaskView,
  type LeanId,
  type WishView,
} from '@qoti/sim';
import { beforeEach, describe, expect, it } from 'vitest';
import { Mirror } from '../../state/mirror';
import { guideList } from '../guide';
import { stretchFor } from './chalk';
import { coachNow, lensFor, onTheWay, turnOf, type Hands } from './coach';

const FREE: Hands = { lens: 'ledger', tool: 'inspect', panel: null, paused: false };

let m: Mirror;
let list: GuideTaskView[];
function open(lean?: LeanId): void {
  m = new Mirror();
  m.load(
    buildView(
      createValley('willow', { ...defaultSettings(), mode: 'standard', guide: true, ...(lean && { lean }) }),
    ),
  );
  list = guideList(m.guide.value!);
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
    // A seat is a seat.
    expect(turnOf(m, task('first-seat'), { ...hearth, tool: 'decor', variant: 'log-seat' }).kind).toBe('use');
    expect(turnOf(m, task('first-seat'), { ...hearth, tool: 'decor', variant: 'lantern' }).kind).toBe('take');
    // The first work can be any work.
    expect(turnOf(m, task('lane-to-gate'), { ...FREE, tool: 'building', variant: 'quarry' }).kind).toBe(
      'use',
    );
    expect(turnOf(m, task('lane-to-gate'), { ...FREE, tool: 'building', variant: 'well' }).kind).toBe('take');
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
    open('plain');
    expect(turnOf(m, { ...task('plain-trees'), count: [2, 3] }, FREE).count).toEqual([2, 3]);
  });

  it('has something to say, and somewhere to point, in every kind of valley', () => {
    for (const lean of [undefined, ...LEAN_IDS]) {
      open(lean);
      for (const t of list) {
        const turn = turnOf(m, t, { ...FREE, lens: t.lens === 'hearth' ? 'hearth' : 'ledger' });
        expect(turn.say.length, `${lean}: ${t.id}`).toBeGreaterThan(10);
        if (turn.kind !== 'take') continue;
        expect(turn.targets.length, `${lean}: ${t.id}`).toBeGreaterThan(0);
        expect(turn.targets[0], `${lean}: ${t.id}`).not.toMatch(/^lens-/);
        if (!('panel' in turn.take!)) expect(turn.chalk, `${lean}: ${t.id}`).toBeTruthy();
      }
    }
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
    const t = task('first-path');
    change([], [['road', turnOf(m, t, FREE).chalk!.tiles, Road.path]]);
    const rest = list.filter((x) => x.id !== 'lane-to-gate');
    expect(coachNow(m, rest, FREE)).toMatchObject({ task: { id: 'first-path' }, turn: { kind: 'done' } });
    const on = coachNow(m, rest, FREE, null, new Set(['first-path']))!;
    expect(on.task.id).not.toBe('first-path');
    expect(on.turn.kind).toBe('take');
  });

  it('is the first on the list that wants somebody, with what the town is seeing to under it', () => {
    expect(coachNow(m, list, FREE)!.task.id).toBe('lane-to-gate');
    list = list.map((t) => (['lane-to-gate', 'first-path'].includes(t.id) ? { ...t, done: true } : t));
    expect(coachNow(m, list, FREE)!.task.id).toBe('first-homes');
    // The brush has been down the lane: the families will see to the rest.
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

  it('leaves wishes for the day somebody has one', () => {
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
