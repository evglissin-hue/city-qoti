// P7I: the finish card's arrival. A new finished project plays the `project` stinger and the card opens
// as its final chord lands (P7B's cardWait), at once when no fanfare played, never on a full load.
import type { FinishedProjectView } from '@qoti/sim';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setAudio, silentAudio } from '../audio/api';
import type { MirrorChange } from '../state/mirror';
import { createUiState } from '../ui/state';
import { projectsAfterUpdate } from './projectsHook';

function host() {
  const ui = createUiState();
  return { ui, mirror: { projectsDone: { value: [] as FinishedProjectView[] } } };
}
const change = (full = false) => ({ full }) as unknown as MirrorChange;
const done = {} as FinishedProjectView;

afterEach(() => {
  setAudio(silentAudio);
  vi.useRealTimers();
});

describe('a project finishing', () => {
  it('opens the card as the final chord lands', () => {
    vi.useFakeTimers();
    const stinger = vi.fn(() => 6);
    setAudio({ ...silentAudio, stinger });
    const s = host();
    projectsAfterUpdate(s, change(true));
    s.mirror.projectsDone.value = [done];
    projectsAfterUpdate(s, change());
    expect(stinger).toHaveBeenCalledWith('project');
    vi.advanceTimersByTime(3900);
    expect(s.ui.projectCard.value).toBeNull();
    vi.advanceTimersByTime(200);
    expect(s.ui.projectCard.value).toBe(done);
  });

  it('opens at once when no fanfare played, and waits at most ten seconds', () => {
    vi.useFakeTimers();
    const s = host();
    projectsAfterUpdate(s, change(true));
    s.mirror.projectsDone.value = [done];
    projectsAfterUpdate(s, change());
    expect(s.ui.projectCard.value).toBe(done);
    s.ui.projectCard.value = null;
    setAudio({ ...silentAudio, stinger: () => 30 });
    s.mirror.projectsDone.value = [done, done];
    projectsAfterUpdate(s, change());
    vi.advanceTimersByTime(9900);
    expect(s.ui.projectCard.value).toBeNull();
    vi.advanceTimersByTime(200);
    expect(s.ui.projectCard.value).toBe(done);
  });

  it('sends nothing for projects already done when the valley loads', () => {
    const s = host();
    s.mirror.projectsDone.value = [done];
    projectsAfterUpdate(s, change(true));
    projectsAfterUpdate(s, change());
    expect(s.ui.projectCard.value).toBeNull();
  });
});
