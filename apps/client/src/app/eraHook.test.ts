// The era's title card: on every screen when the era turns, once per seat, and once for a seat that
// opens the valley later; never twice in a session, even where the browser keeps no storage.
import type { EraView } from '@qoti/sim';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MirrorChange } from '../state/mirror';
import { carryChaptersSeen, chapterSeen, markChapterSeen } from '../ui/chapter';
import { carryErasSeen, eraSeen, markEraSeen } from '../ui/era';
import { createUiState } from '../ui/state';
import { eraAfterUpdate } from './eraHook';

const steam: EraView = {
  era: 'steam',
  since: 44,
  opens: { hearth: ['The clinic'], ledger: ['The steam mill'] },
};
const old: EraView = { era: 'old', since: 0, opens: { hearth: [], ledger: [] } };

function host(era: EraView | null, seat = 0) {
  return { ui: createUiState(), seat, target: { valleyId: 'vale' }, mirror: { era: { value: era } } };
}
const change = (full = false) => ({ full }) as unknown as MirrorChange;

/** A localStorage for a test environment without one. */
function memoryStorage() {
  const kept = new Map<string, string>();
  return {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
  };
}

beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()));
afterEach(() => vi.unstubAllGlobals());

describe('the era moment', () => {
  it('stays quiet in the Old Age', () => {
    for (const era of [null, old]) {
      const s = host(era);
      eraAfterUpdate(s, change(true));
      eraAfterUpdate(s, change());
      expect(s.ui.eraCard.value).toBeNull();
    }
  });

  it('shows the title card when the era turns, and once only', () => {
    const s = host(old);
    eraAfterUpdate(s, change(true));
    s.mirror.era.value = steam;
    eraAfterUpdate(s, change());
    expect(s.ui.eraCard.value).toBe(steam);
    // Dismissed: later updates leave it be.
    s.ui.eraCard.value = null;
    eraAfterUpdate(s, change());
    eraAfterUpdate(s, change(true));
    expect(s.ui.eraCard.value).toBeNull();
  });

  it('a seat that opens the valley later sees it once, on the full load', () => {
    const late = host(steam, 1);
    eraAfterUpdate(late, change(true));
    expect(late.ui.eraCard.value).toBe(steam);
  });

  it('a seat that has read it is not shown it again on another visit', () => {
    markEraSeen('vale', 0, 'steam');
    const back = host(steam, 0);
    eraAfterUpdate(back, change(true));
    expect(back.ui.eraCard.value).toBeNull();
    // The other seat keeps its own memory.
    const partner = host(steam, 1);
    eraAfterUpdate(partner, change(true));
    expect(partner.ui.eraCard.value).toBe(steam);
  });

  it('shows once a session where storage is blocked', () => {
    const blocked = () => {
      throw new Error('blocked');
    };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });
    const s = host(steam);
    eraAfterUpdate(s, change(true));
    expect(s.ui.eraCard.value).toBe(steam);
    s.ui.eraCard.value = null;
    eraAfterUpdate(s, change());
    expect(s.ui.eraCard.value).toBeNull();
  });

  it('a valley that moves online keeps what its seat has read (the id is new, the valley is not)', () => {
    markEraSeen('solo-vale', 0, 'steam');
    markChapterSeen('solo-vale', 0, 'village');
    carryErasSeen('solo-vale', 'online-vale', 0);
    carryChaptersSeen('solo-vale', 'online-vale', 0);
    expect(eraSeen('online-vale', 0, 'steam')).toBe(true);
    expect(chapterSeen('online-vale', 0, 'village')).toBe(true);
    // Only what was read: the Town chapter and the partner's seat are still new.
    expect(chapterSeen('online-vale', 0, 'town')).toBe(false);
    expect(eraSeen('online-vale', 1, 'steam')).toBe(false);
    const moved = { ...host(steam, 0), target: { valleyId: 'online-vale' } };
    eraAfterUpdate(moved, change(true));
    expect(moved.ui.eraCard.value).toBeNull();
  });
});
