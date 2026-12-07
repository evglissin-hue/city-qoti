// @vitest-environment happy-dom
// P7B: the big moments' fanfares (app/stingersHook.ts). Each moment plays its stinger once, never on
// a full load; the Charter's card waits for its fanfare but opens at once on a click, and opens
// straight away when the stinger played its synth cue instead (no recording, muted, or the band).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setAudio, silentAudio, type AudioApi, type StingerId } from '../audio/api';
import type { MirrorChange } from '../state/mirror';
import { createUiState, type UiState } from '../ui/state';
import {
  announceRankUp,
  pendingRankUp,
  cardWait,
  ROSETTE_FROM,
  stingersAfterUpdate,
  type StingerReads,
} from './stingersHook';

function change(patch: Partial<MirrorChange> = {}): MirrorChange {
  return { full: false, life: [], seasonCard: null, rankUp: null, ...patch } as unknown as MirrorChange;
}

function reads(): StingerReads & {
  patterns: Map<string, { discovered: boolean }>;
  projectsDone: { value: unknown[] };
  show: { value: { tick: number; classes: { rosette: number }[] }[] };
} {
  return {
    patterns: new Map([['green', { discovered: true }]]),
    projectsDone: { value: [] },
    show: { value: [] },
  };
}

let played: StingerId[] = [];
let cues: string[] = [];
let seconds = 0;
const fake: AudioApi = {
  ...silentAudio,
  stinger: (id) => {
    played.push(id);
    return seconds;
  },
  cueAt: (id) => cues.push(id),
};

beforeEach(() => {
  played = [];
  cues = [];
  seconds = 0;
  setAudio(fake);
});
afterEach(() => {
  setAudio(silentAudio);
  vi.useRealTimers();
});

describe('the moments', () => {
  it('plays each moment once and nothing on a full load', () => {
    const ui = createUiState();
    const m = reads();
    stingersAfterUpdate({ ui, mirror: m }, change({ full: true }));
    m.patterns.set('mill', { discovered: true });
    m.projectsDone.value.push({});
    stingersAfterUpdate({ ui, mirror: m }, change({ full: true }));
    expect(played).toEqual([]);
    m.patterns.set('orchard', { discovered: true });
    stingersAfterUpdate({ ui, mirror: m }, change());
    expect(played).toEqual(['pattern']);
    stingersAfterUpdate({ ui, mirror: m }, change());
    expect(played).toEqual(['pattern']);
  });

  it('knows a master, a season, a project and a rosette', () => {
    const ui = createUiState();
    const m = reads();
    stingersAfterUpdate({ ui, mirror: m }, change({ full: true }));
    stingersAfterUpdate(
      { ui, mirror: m },
      change({ life: [{ kind: 'master', residents: [1], text: '' }] } as Partial<MirrorChange>),
    );
    stingersAfterUpdate({ ui, mirror: m }, change({ seasonCard: {} } as Partial<MirrorChange>));
    m.projectsDone.value.push({});
    stingersAfterUpdate({ ui, mirror: m }, change());
    // Highly commended is a card, not a rosette.
    m.show.value.push({ tick: 100, classes: [{ rosette: ROSETTE_FROM - 1 }] });
    stingersAfterUpdate({ ui, mirror: m }, change());
    m.show.value.push({ tick: 200, classes: [{ rosette: 0 }, { rosette: ROSETTE_FROM }] });
    stingersAfterUpdate({ ui, mirror: m }, change());
    expect(played).toEqual(['master', 'season', 'project', 'rosette']);
  });
});

describe('the Charter', () => {
  const up = { rank: 'village' as const, text: 'Hear ye.' };
  const host = (ui: UiState) => ({ ui, mirror: { buildings: new Map() } });

  it('opens the card at once when the cue played instead', () => {
    const ui = createUiState();
    announceRankUp(host(ui), up);
    expect(played).toEqual(['charter']);
    expect(ui.rankUp.value).toEqual(up);
  });

  it('waits for the fanfare', () => {
    vi.useFakeTimers();
    seconds = 9.5;
    const ui = createUiState();
    announceRankUp(host(ui), up);
    expect(ui.rankUp.value).toBeNull();
    expect(pendingRankUp(ui)).toEqual(up);
    // As the final chord lands: two seconds before the fanfare's end.
    vi.advanceTimersByTime(7400);
    expect(ui.rankUp.value).toBeNull();
    vi.advanceTimersByTime(100);
    expect(ui.rankUp.value).toEqual(up);
    expect(pendingRankUp(ui)).toBeNull();
  });

  it('waits at most ten seconds, and at once for a very short fanfare', () => {
    expect(cardWait(0)).toBe(0);
    expect(cardWait(1.5)).toBe(0);
    expect(cardWait(9.5)).toBe(7.5);
    // A fanfare queued behind another (the engine's seconds include the wait) still opens by 10 s.
    expect(cardWait(20)).toBe(10);
  });

  it('opens on any click', () => {
    seconds = 9.5;
    const ui = createUiState();
    announceRankUp(host(ui), up);
    expect(ui.rankUp.value).toBeNull();
    window.dispatchEvent(new Event('pointerdown'));
    expect(ui.rankUp.value).toEqual(up);
    // Once: a later click does nothing more.
    ui.rankUp.value = null;
    window.dispatchEvent(new Event('pointerdown'));
    expect(ui.rankUp.value).toBeNull();
  });

  it('rings the town hall bell from the hall', () => {
    const ui = createUiState();
    const buildings = new Map([[5, { id: 5, def: 'town-hall', stage: 'built', x: 10, z: 12 }]]);
    announceRankUp({ ui, mirror: { buildings } }, up);
    expect(cues).toEqual(['bell']);
  });
});
