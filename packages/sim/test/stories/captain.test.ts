// Captain Wendell Rook (docs/build/i4-wave-notes.md, Ruling 40): he comes to a Town, each of his five
// steps waits for what its letter asks (the river, never a pond; both lanes for the lit door and the
// full jug; residents and guests together for the evening), and his finale unlocks the Lighthouse.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { evaluate } from '../../src/conditions';
import { MAP_SIZE } from '../../src/constants';
import type { Building, WorldState } from '../../src/contracts';
import { Water } from '../../src/map/layers';
import { byPlaceId, newPlaceState } from '../../src/state/evenings';
import { insertBuilding } from '../../src/state/place';
import { achievable } from '../../src/systems/hearth/wishes/achievable';
import { meetsRequires } from '../../src/systems/innovations/api';
import { dayIndex } from '../../src/systems/residents/time';
import { advanceStories, SETTLE_TICKS, STEP_GAP, storyBinding } from '../../src/systems/stories';
import { createTickCtx } from '../../src/turn';
import { storyView } from '../../src/view/village';
import { villageFixture } from '../fixtures/village';
import { eventsOf, placeDecorNear, resident, skip, skipToHour } from '../lives/helpers';

const ARC = content.storyById.get('captain')!;
const G = (id: string) => content.goodIndex.get(id)!;

function put(s: WorldState, def: string, x: number, z: number): Building {
  return insertBuilding(s, null, content.buildingById.get(def)!, x, z, 0, 0, { site: false });
}

/** A Village with a vacant home, every other arc told, so the captain is the only one to come. */
function scene() {
  const f = villageFixture();
  const s = f.state;
  for (const st of s.stories) {
    if (st.arc === 'captain') continue;
    st.residentId = 999_999;
    st.step = content.storyById.get(st.arc)!.steps.length;
  }
  put(s, 'cottage', 110, 80);
  return { s, ctx: createTickCtx(s) };
}

/** The inn's place row with tonight's count of the town's own folk and of guests. */
function evening(s: WorldState, inn: Building, visitors: number, guests: number): void {
  const id = `host:${inn.id}`;
  s.places = s.places.filter((r) => r.id !== id);
  const row = newPlaceState(id, 'The inn', dayIndex(s.tick));
  row.visitors = [0, visitors];
  row.takings = [0, 0];
  row.sold = [0, 0];
  row.served = [0, 0];
  if (guests > 0) row.guests = [guests];
  s.places.push(row);
  s.places.sort(byPlaceId);
}

describe('Captain Wendell Rook', () => {
  it('is the last arc in the list, one of the Riverfolk, with five steps and the Lighthouse for a finale', () => {
    expect(content.stories.at(-1)).toBe(ARC);
    expect(ARC.character).toMatchObject({ given: 'Wendell', family: 'Rook', species: 'otter' });
    expect(ARC.steps).toHaveLength(5);
    expect(ARC.finale.unlock).toEqual(['lighthouse']);
    expect(content.buildingById.get('lighthouse')?.requires).toEqual({ story: true });
    // Written to the town: no letter leans on a second founder.
    for (const text of [ARC.hello, ARC.finale.letter, ...ARC.steps.flatMap((x) => [x.letter, x.hint])]) {
      expect(text).not.toMatch(/both|partner|the two of you|!/i);
    }
  });

  it('comes to a Town, not to a Village', () => {
    const { s, ctx } = scene();
    skipToHour(s, 10);
    expect(evaluate(s, ARC.arrival, {})).toBe(false);
    expect(advanceStories(s, ctx)).toBeNull();
    s.charter.rank = 'town';
    expect(advanceStories(s, ctx)).toBe('captain');
    const st = s.stories.find((x) => x.arc === 'captain')!;
    const r = resident(s, st.residentId);
    expect(r.story).toBe('captain');
    expect(`${r.given} ${r.family}`).toBe('Wendell Rook');
  });

  it('each step waits for what its letter asks, and the finale unlocks the Lighthouse', () => {
    const { s, ctx } = scene();
    s.charter.rank = 'town';
    const st = s.stories.find((x) => x.arc === 'captain')!;
    skipToHour(s, 10);
    expect(advanceStories(s, ctx)).toBe('captain');
    const r = resident(s, st.residentId);
    skip(s, SETTLE_TICKS);
    expect(advanceStories(s, ctx)).toBe('captain');
    expect(st.step).toBe(0);
    const goal = (i: number) => evaluate(s, ARC.steps[i]!.goal, storyBinding(s, r));
    /** The open step is not met, stays open, then `meet` closes it. */
    const step = (i: number, meet: () => void): void => {
      expect(st.step).toBe(i);
      expect(achievable(s, ARC.steps[i]!.goal), `step ${i} can be met`).toBe(true);
      skip(s, STEP_GAP);
      expect(goal(i), `step ${i} is not met before its work`).toBe(false);
      expect(advanceStories(s, ctx)).toBeNull();
      meet();
      expect(goal(i), `step ${i} is met`).toBe(true);
      expect(advanceStories(s, ctx)).toBe('captain');
    };

    // A Promenade by the Water stands.
    step(0, () => {
      s.hearth.sites.push({
        pattern: 'promenade-by-the-water',
        anchor: 60 * MAP_SIZE + 98,
        members: [],
        tiles: [],
        seats: [0],
        tick: s.tick,
      });
      // Discovering it is what unlocks the mooring post.
      s.hearth.unlocked.push('mooring-post');
    });

    // Two mooring posts: one is not enough.
    step(1, () => {
      const post = () =>
        s.decor.push({ id: s.nextId++, def: 'mooring-post', fx: 0, fz: 0, rot: 0, builtBy: 0 });
      post();
      expect(goal(1)).toBe(false);
      post();
    });

    // An inn within six tiles of the river: one by a pond is not it.
    let inn!: Building;
    step(2, () => {
      const inland = put(s, 'inn', 46, 52);
      for (let x = 50; x < 54; x++) s.map.water[53 * MAP_SIZE + x] = Water.pond;
      expect(goal(2), 'an inn by a pond').toBe(false);
      s.buildings = s.buildings.filter((b) => b.id !== inland.id);
      for (let x = 50; x < 54; x++) s.map.water[53 * MAP_SIZE + x] = Water.none;
      // The river runs at x 100 and 101: seven tiles off is too far, four is by the water.
      const far = put(s, 'inn', 90, 56);
      expect(goal(2), 'an inn seven tiles from the river').toBe(false);
      s.buildings = s.buildings.filter((b) => b.id !== far.id);
      inn = put(s, 'inn', 94, 56);
      inn.rt!.input.fill(0);
    });

    // A lit door and a full jug: the Hearth's part alone does not close it.
    step(3, () => {
      for (let i = 0; i < 3; i++) expect(placeDecorNear(s, 'lantern', inn.x, inn.z, 3)).toBe(true);
      expect(goal(3), 'lanterns and an empty cellar').toBe(false);
      expect(storyView(s, st).parts?.map((p) => p.done)).toEqual([true, false]);
      inn.rt!.input[G('cider')] = 6;
    });

    // An evening at it: six folk in one evening, the town's own and guests together.
    step(4, () => {
      evening(s, inn, 5, 0);
      expect(goal(4), 'five of the town').toBe(false);
      evening(s, inn, 3, 3);
    });

    expect(st.step).toBe(ARC.steps.length);
    expect(s.hearth.unlocked).toContain('lighthouse');
    const lighthouse = content.buildingById.get('lighthouse')!;
    expect(meetsRequires(s, lighthouse.requires, lighthouse.id)).toBe(true);
    const letters = eventsOf(ctx.events, 'story.step').map((e) => e.letter);
    expect(letters).toHaveLength(ARC.steps.length + 2);
    for (const l of letters) expect(l.text).not.toMatch(/\{\w+\}/);
    expect(s.chronicle.some((c) => c.kind === 'story-finale' && c.text.includes('Wendell Rook'))).toBe(true);
  });

  it('keeps the Lighthouse from a valley whose captain has not finished', () => {
    const { s } = scene();
    const lighthouse = content.buildingById.get('lighthouse')!;
    expect(meetsRequires(s, lighthouse.requires, lighthouse.id)).toBe(false);
  });
});
