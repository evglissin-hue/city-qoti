// P7J: the results card's arrival. A new result plays the rosette stinger only for a rosette proper
// (third or better in some class) and the card arrives as post when it ends; highly commended at best,
// or nothing, arrives at once with no fanfare; a full load sends nothing.
import type { ShowResultView } from '@qoti/sim';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setAudio, silentAudio } from '../audio/api';
import { isQuiet } from '../ui/cards';
import { mockShowResult } from '../ui/mocks/show';
import { createUiState } from '../ui/state';
import type { MirrorChange } from '../state/mirror';
import { showAfterUpdate } from './showHook';

function host() {
  const ui = createUiState();
  const show = { value: [] as ShowResultView[] };
  return { ui, mirror: { show } };
}
const change = (full = false) => ({ full }) as unknown as MirrorChange;
const withRosettes = (...ranks: number[]): ShowResultView => ({
  ...mockShowResult,
  tick: mockShowResult.tick + ranks.length,
  classes: mockShowResult.classes.map((c, i) => ({ ...c, rosette: (ranks[i] ?? 0) as 0 | 1 | 2 | 3 | 4 })),
  prize: undefined,
});

afterEach(() => {
  setAudio(silentAudio);
  vi.useRealTimers();
});

describe('the County Show results arriving', () => {
  it('plays the stinger for a third or better and posts the card when it ends', () => {
    vi.useFakeTimers();
    const stinger = vi.fn(() => 6);
    setAudio({ ...silentAudio, stinger });
    const s = host();
    showAfterUpdate(s, change(true));
    s.mirror.show.value = [withRosettes(2, 1)];
    showAfterUpdate(s, change());
    expect(stinger).toHaveBeenCalledWith('rosette');
    expect(s.ui.showCard.value).toBeNull();
    // The card opens as the final chord lands: 2 s before the end of a 6 s stinger.
    vi.advanceTimersByTime(3900);
    expect(s.ui.showCard.value).toBeNull();
    vi.advanceTimersByTime(200);
    expect(s.ui.showCard.value).toBe(s.mirror.show.value[0]);
    expect(isQuiet({ ui: s.ui }, 'show-results')).toBe(true);
  });

  it('sends highly commended at best, or nothing, at once with no fanfare', () => {
    for (const ranks of [
      [1, 1, 0],
      [0, 0, 0],
    ]) {
      const stinger = vi.fn(() => 6);
      setAudio({ ...silentAudio, stinger });
      const s = host();
      showAfterUpdate(s, change(true));
      s.mirror.show.value = [withRosettes(...ranks)];
      showAfterUpdate(s, change());
      expect(stinger).not.toHaveBeenCalled();
      expect(s.ui.showCard.value).toBe(s.mirror.show.value[0]);
      expect(isQuiet({ ui: s.ui }, 'show-results')).toBe(true);
    }
  });

  it('sends nothing for a result already there when the valley loads', () => {
    const s = host();
    s.mirror.show.value = [withRosettes(4, 4)];
    showAfterUpdate(s, change(true));
    showAfterUpdate(s, change());
    expect(s.ui.showCard.value).toBeNull();
  });
});
