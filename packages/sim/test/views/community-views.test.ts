// P7.0: the snapshot carries the project, the finished projects and the show.
import { describe, expect, it } from 'vitest';
import { createWorld, defaultSettings } from '../../src/state/create';
import { base64ToBytes } from '../../src/state/base64';
import { deserialize } from '../../src/state/serialize';
import v9 from '../golden/v9-ember-day84.json';
import { buildView } from '../../src/view';
import { projectsDoneView, projectView, showView } from '../../src/view/community';

describe('the P7 views', () => {
  it('are empty on a fresh valley, and the snapshot carries them', () => {
    const s = createWorld('p7-views', defaultSettings());
    const v = buildView(s);
    expect(v.project).toBeNull();
    expect(v.projectsDone).toEqual([]);
    expect(v.show).toEqual([]);
  });

  it('projectView reads the site, and is null when the site is gone', () => {
    const s = deserialize(base64ToBytes(v9.save));
    const site = s.buildings[0]!;
    s.projects.active = {
      def: 'x',
      siteId: site.id,
      startedBy: 1,
      startedTick: 0,
      stage: 2,
      workDay: 5,
      calledBy: 0,
      volunteers: [3, 4, 9],
    };
    expect(projectView(s)).toEqual({
      def: 'x',
      siteId: site.id,
      x: site.x,
      z: site.z,
      rot: site.rot,
      startedBy: 1,
      stage: 2,
      workDay: 5,
      calledBy: 0,
      volunteers: 3,
      // P7I (additive): who they are.
      hands: 0,
      volunteerIds: [3, 4, 9],
    });
    s.projects.active.siteId = 999_999;
    expect(projectView(s)).toBeNull();
  });

  it('projectsDoneView and showView copy the saved lists', () => {
    const s = createWorld('p7-views', defaultSettings());
    s.projects.done.push({ def: 'a', siteId: 1, tick: 9 });
    s.show.results.push({ year: 0, tick: 5, classes: [{ cls: 'c', raw: 1, value: 1, rosette: 4 }] });
    expect(projectsDoneView(s)).toEqual(s.projects.done);
    expect(projectsDoneView(s)[0]).not.toBe(s.projects.done[0]);
    expect(showView(s)).toEqual(s.show.results);
    expect(showView(s)[0]!.classes[0]).not.toBe(s.show.results[0]!.classes[0]);
  });
});
