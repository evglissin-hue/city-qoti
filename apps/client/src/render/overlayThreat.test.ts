// P12B: the Threat overlay's watched wash (overlayThreatDraw.ts) and the overlays both lenses list.
import { buildView, createWorld, defaultSettings, MAP_SIZE, WATCHED, type SimEvent } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { Mirror } from '../state/mirror';
import { overlays } from '../ui/lenses';
import { washAlpha, washed, WATCHED_WASH_ALPHA, watchedWash } from './overlayThreatDraw';

const N = MAP_SIZE;

function mirror(): Mirror {
  const m = new Mirror();
  m.load(buildView(createWorld('p12b-wash', defaultSettings())));
  return m;
}

const apply = (m: Mirror, events: SimEvent[]) => m.apply({ t: m.lastTurn.value + 1, events, patches: [] });

describe('the watched wash', () => {
  it('reads eyes tonight and eyes now as one tint, and nothing else', () => {
    const flags = new Uint8Array(N * N);
    flags[10 * N + 10] = WATCHED.lit;
    flags[10 * N + 11] = WATCHED.usual;
    flags[10 * N + 12] = WATCHED.folk;
    flags[10 * N + 13] = WATCHED.post | WATCHED.tower;
    for (let x = 10; x <= 13; x++) expect(washed(flags, x, 10)).toBe(1);
    expect(washed(flags, 14, 10)).toBe(0);
    expect(washed(flags, -1, 10)).toBe(0);
  });

  it('is soft: full only inside a watched block, fading over a tile at its edge', () => {
    const flags = new Uint8Array(N * N);
    for (let z = 20; z < 24; z++) for (let x = 20; x < 24; x++) flags[z * N + x] = WATCHED.lit;
    expect(washAlpha(flags, 22, 22)).toBeCloseTo(WATCHED_WASH_ALPHA);
    expect(washAlpha(flags, 20, 22)).toBeCloseTo(WATCHED_WASH_ALPHA / 2);
    expect(washAlpha(flags, 20, 20)).toBeCloseTo(WATCHED_WASH_ALPHA / 4);
    expect(washAlpha(flags, 30, 30)).toBe(0);
    // Low contrast: never more than about a quarter opaque.
    expect(WATCHED_WASH_ALPHA).toBeLessThanOrEqual(0.3);
  });

  it('draws nothing before the flags come or with nothing watched, and a sheet once they do', () => {
    const m = mirror();
    expect(watchedWash(m, m.watched.value?.flags)).toBeNull();
    expect(watchedWash(m, new Uint8Array(N * N))).toBeNull();
    const flags = new Uint8Array(N * N);
    flags[40 * N + 40] = WATCHED.lit;
    const change = apply(m, [{ e: 'watched.updated', w: { flags } }]);
    expect(change.watched).toBe(true);
    const geo = watchedWash(m, m.watched.value?.flags);
    expect(geo).not.toBeNull();
    expect(geo!.getAttribute('position').count).toBeGreaterThan(0);
  });
});

describe('danger in both lenses', () => {
  it('the Hearth and the Ledger both list the Threat and Floodplain overlays', () => {
    for (const lens of ['hearth', 'ledger'] as const) {
      const ids = overlays.filter((o) => o.lens === lens).map((o) => o.id);
      expect(ids, lens).toContain('threat');
      expect(ids, lens).toContain('floodplain');
    }
    const threat = overlays.find((o) => o.id === 'threat' && o.lens === 'hearth')!;
    // The legend line names the wash.
    expect(threat.hint).toMatch(/eyes tonight/);
  });

  it('keeps the registry sorted by id, then lens', () => {
    const keys = overlays.map((o) => `${o.id}:${o.lens}`);
    expect(keys).toEqual([...keys].sort());
  });
});
