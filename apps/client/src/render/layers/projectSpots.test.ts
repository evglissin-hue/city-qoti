// P7I: the projects' sound spots: the work loop at the site through a work day's hours, and the barn
// dance's live tune at the great barn through its evening, and nothing else.
import { describe, expect, it } from 'vitest';
import { START_HOUR, TICKS_PER_DAY, TICKS_PER_HOUR, type BuildingView, type ProjectView } from '@qoti/sim';
import { projectSpots } from './projects';

const at = (day: number, hour: number): number => day * TICKS_PER_DAY + (hour - START_HOUR) * TICKS_PER_HOUR;
const site = { id: 7, def: 'village-sign', x: 10, z: 20, rot: 0, stage: 'construction' } as BuildingView;
const barn = { id: 9, def: 'great-barn', x: 30, z: 30, rot: 0, stage: 'built' } as BuildingView;
const find = (id: number): BuildingView | undefined => (id === 7 ? site : id === 9 ? barn : undefined);
const project = (workDay: number, volunteers: number): ProjectView => ({
  def: 'village-sign',
  siteId: 7,
  x: 10,
  z: 20,
  rot: 0,
  startedBy: 0,
  stage: 1,
  workDay,
  calledBy: 1,
  volunteers,
});

describe('the projects sound spots', () => {
  it('play the work at the site from 9 to 4 on the work day, once folk have come', () => {
    const noon = projectSpots(at(4, 12), project(4, 5), [], find);
    expect(noon).toHaveLength(1);
    expect(noon[0]).toMatchObject({ sound: 'project-work', play: 'loop', x: 11, z: 20.5 });
    expect(noon[0]!.music).toBeUndefined();
    expect(projectSpots(at(4, 8), project(4, 5), [], find)).toEqual([]);
    expect(projectSpots(at(4, 16), project(4, 5), [], find)).toEqual([]);
    expect(projectSpots(at(3, 12), project(4, 5), [], find)).toEqual([]);
    expect(projectSpots(at(4, 12), project(4, 0), [], find)).toEqual([]);
  });

  it('play the barn dance as live music from the great barn on its autumn evening', () => {
    const done = [{ def: 'barn-raising', siteId: 9, tick: 0 }];
    // Autumn (season 2), day 3: day index 14.
    const dance = projectSpots(at(14, 20), null, done, find);
    expect(dance).toHaveLength(1);
    expect(dance[0]).toMatchObject({ sound: 'barn-dance', play: 'loop', music: true });
    expect(projectSpots(at(14, 18), null, done, find)).toEqual([]);
    expect(projectSpots(at(14, 22), null, done, find)).toEqual([]);
    expect(projectSpots(at(13, 20), null, done, find)).toEqual([]);
    expect(projectSpots(at(14, 20), null, [], find)).toEqual([]);
  });
});
