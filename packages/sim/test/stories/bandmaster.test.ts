// Juniper Reed, bandmaster (docs/build/i4-wave-notes.md, Ruling 41): her arc done and a bandstand
// standing, the masters' pass names her its master. She counts for Master of the House and for a master in the town,
// and a band night with its bandmaster draws more.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { evaluate } from '../../src/conditions';
import { ResidentFlags } from '../../src/constants';
import { insertBuilding } from '../../src/state/place';
import { isMaster, masterTitle, mastersCount, mastersMade } from '../../src/systems/masters/api';
import { bandmasterInTown } from '../../src/systems/tourism/api';
import { mastersDay, masterWorld, res } from '../masters/masterFixture';

const ARC = content.storyById.get('musician')!;

describe('Juniper Reed is the bandmaster', () => {
  it('has the bandstand for her mastery, a title with no good, crew or level', () => {
    expect(ARC.mastery).toBe('bandstand');
    expect(content.masterByOf.get('bandstand')).toEqual({ of: 'bandstand', title: 'bandmaster' });
    expect(content.buildingById.get('bandstand')?.host).toBeDefined();
  });

  it('is named once her arc is done and a bandstand stands, and counts as a master in the town', () => {
    const w = masterWorld();
    const s = w.state;
    const j = res(s, w.crew[2]!);
    j.flags |= ResidentFlags.story;
    const story = { arc: 'musician', residentId: j.id, step: ARC.steps.length - 1, stepTick: 0 };
    s.stories.push(story);
    mastersDay(s, false);
    expect(isMaster(j)).toBe(false);
    expect(bandmasterInTown(s)).toBe(false);
    // Her arc done, and no bandstand yet: the title waits for something to be master of.
    story.step = ARC.steps.length;
    mastersDay(s, false);
    expect(isMaster(j)).toBe(false);
    expect(mastersMade(s)).toBe(0);
    expect(bandmasterInTown(s)).toBe(false);
    insertBuilding(s, null, content.buildingById.get('bandstand')!, 120, 120, 0, 0, { site: false });
    mastersDay(s, false);
    expect(isMaster(j)).toBe(true);
    expect(j.mastery).toBe('bandstand');
    expect(masterTitle(j)).toBe('bandmaster');
    expect(bandmasterInTown(s)).toBe(true);
    // Master of the House, and the Town Charter's master in the town.
    expect(mastersMade(s)).toBe(1);
    expect(mastersCount(s)).toBe(1);
    expect(evaluate(s, { count: { what: 'masters', atLeast: 1 } }, {})).toBe(true);
    expect(evaluate(s, { count: { what: 'mastersMade', atLeast: 1 } }, {})).toBe(true);
    expect(s.chronicle.some((c) => c.kind === 'master-story' && c.text.includes('bandmaster'))).toBe(true);
    // No trade's season is used by her.
    expect(s.masters.lastMade).toEqual([]);
  });
});
