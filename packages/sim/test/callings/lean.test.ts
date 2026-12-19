import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import {
  AGENT_STRIDE,
  AgentFlags,
  LEAN_IDS,
  LEDGER_CATEGORIES,
  MAP_SIZE,
  TICKS_PER_HOUR,
} from '../../src/constants';
import type { LeanId, ValleySettings, WorldState } from '../../src/contracts';
import { generateValley } from '../../src/map/worldgen';
import { createWorld, defaultSettings } from '../../src/state/create';
import { hashState } from '../../src/state/hash';
import { landmarkPiece, leanGoods } from '../../src/state/lean';
import { deserialize, serialize } from '../../src/state/serialize';
import { callings, visitorPennies, visitorShare } from '../../src/systems/callings';
import { advanceTo, createTickCtx } from '../../src/turn';
import { DAY_VISITOR_ID_BASE, writeDayVisitorRows } from '../../src/view/season/visitors';
import { rejection, run } from '../helpers';

const S = MAP_SIZE;
const standard = (lean?: LeanId): ValleySettings => ({
  ...defaultSettings(),
  mode: 'standard',
  ...(lean && { lean }),
});

function joined(state: WorldState): WorldState {
  run(state, { t: 'sys.seatJoined', seat: 0 });
  return state;
}

describe('P12H: the lean is picked at founding and fixed', () => {
  it('reaches the settings, and valley.setSettings cannot change it', { tags: ['long'] }, () => {
    const s = joined(createWorld('hazel', standard('river')));
    expect(s.settings.lean).toBe('river');
    expect(rejection(run(s, { t: 'valley.setSettings', settings: { lean: 'plain' } }))).toBe('NOT_ALLOWED');
    expect(
      rejection(run(s, { t: 'valley.setSettings', settings: { lean: 'plain', townName: 'Elsewhere' } })),
    ).toBe('NOT_ALLOWED');
    expect(s.settings.lean).toBe('river');
    expect(s.settings.townName).not.toBe('Elsewhere');
    // A valley with none cannot be given one either.
    const none = joined(createWorld('hazel', standard()));
    expect(rejection(run(none, { t: 'valley.setSettings', settings: { lean: 'garden' } }))).toBe(
      'NOT_ALLOWED',
    );
    expect('lean' in none.settings).toBe(false);
  });

  it('reads the goods each lean is known for, and none with no lean', () => {
    expect(leanGoods(createWorld('hazel', standard()))).toEqual([]);
    for (const id of LEAN_IDS) {
      const want = content.leanById.get(id)!.goods.map((g) => content.goodIndex.get(g)!);
      expect(leanGoods(createWorld('hazel', { ...defaultSettings(), lean: id }))).toEqual(
        [...want].sort((a, b) => a - b),
      );
    }
  });

  it('founds the very valley its card drew', { tags: ['long'] }, () => {
    for (const lean of LEAN_IDS) {
      const card = generateValley('w7k2', { ...defaultSettings(), lean }).map;
      const world = createWorld('w7k2', { ...defaultSettings(), lean }).map;
      for (const layer of ['height', 'terrain', 'water', 'tree', 'deposit', 'fertility', 'road'] as const)
        expect(world[layer], `${lean} ${layer}`).toEqual(card[layer]);
    }
  });
});

describe('P12H: the landmarks', () => {
  it('stands the summerhouse and the shrine, and only for Garden and Shrine', () => {
    for (const lean of LEAN_IDS) {
      const s = createWorld('hazel', standard(lean));
      const want = content.leanById.get(lean)!.landmark?.decor;
      const pieces = s.decor.filter((d) => content.decorById.get(d.def)?.tags.includes('lean-landmark'));
      expect(
        pieces.map((d) => d.def),
        lean,
      ).toEqual(want ? [want] : []);
      expect(landmarkPiece(s)?.def, lean).toBe(want);
    }
    expect(createWorld('hazel', standard()).decor).toEqual([]);
  });

  it('cannot be moved or removed, by either seat', () => {
    const s = joined(createWorld('hazel', standard('shrine')));
    run(s, { t: 'sys.seatJoined', seat: 1 });
    const piece = landmarkPiece(s)!;
    for (const seat of [0, 1] as const) {
      expect(rejection(run(s, { t: 'decor.remove', ids: [piece.id] }, seat))).toBe('NOT_ALLOWED');
      expect(
        rejection(run(s, { t: 'decor.move', id: piece.id, fx: piece.fx + 512, fz: piece.fz, rot: 0 }, seat)),
      ).toBe('NOT_ALLOWED');
    }
    expect(landmarkPiece(s)).toEqual(piece);
  });

  it('survives a save and a load', () => {
    for (const lean of ['garden', 'shrine'] as const) {
      const s = createWorld('hazel', standard(lean));
      const back = deserialize(serialize(s));
      expect(back.settings.lean).toBe(lean);
      expect(landmarkPiece(back)).toEqual(landmarkPiece(s));
      expect(hashState(back)).toBe(hashState(s));
    }
  });

  it('stands clear of the start area and on dry land', () => {
    for (const lean of ['garden', 'shrine'] as const)
      for (const seed of ['hazel', 'alpha', 'qoti']) {
        const s = createWorld(seed, standard(lean));
        const p = landmarkPiece(s)!;
        const x = Math.floor(p.fx / 256);
        const z = Math.floor(p.fz / 256);
        const [x0, z0, x1, z1] = s.meta.startArea;
        expect(x >= x0 && x <= x1 && z >= z0 && z <= z1, `${lean} ${seed}`).toBe(false);
        expect(s.map.water[z * S + x], `${lean} ${seed}`).toBe(0);
        // Nothing of the starting town stands on it.
        expect(s.map.occupant[z * S + x], `${lean} ${seed}`).toBe(0);
      }
  });
});

describe('P12H: day visitors before any calling', { tags: ['long'] }, () => {
  it('is booked at half of visitorPennies for Garden and Shrine from the first days, and none for the others', () => {
    const cat = LEDGER_CATEGORIES.findIndex((c) => c.id === 'visitors');
    for (const lean of [undefined, ...LEAN_IDS]) {
      const s = joined(createWorld('hazel', standard(lean)));
      s.time.connected = [0];
      const ctx = createTickCtx(s);
      // Two days in: the first households are home, and it is still the first season.
      while (s.tick < 2 * 24 * TICKS_PER_HOUR) advanceTo(s, s.lastTurn + 1, ctx);
      expect(s.households.length, `${lean}`).toBeGreaterThan(0);
      const before = s.economy.today.money[cat]!;
      const pennies = visitorPennies(s);
      expect(pennies, `${lean}`).toBeGreaterThan(0);
      callings.tick(s, createTickCtx(s));
      const booked = s.economy.today.money[cat]! - before;
      const mark = lean && content.leanById.get(lean)!.landmark;
      expect(booked, `${lean}`).toBe(mark ? Math.floor(pennies / 2) : 0);
      expect(visitorShare(s)?.landmark ?? false, `${lean}`).toBe(!!mark);
      // A calling's visitors take their place in full.
      s.townBook.callings.push('garden-village');
      const again = s.economy.today.money[cat]!;
      callings.tick(s, createTickCtx(s));
      expect(s.economy.today.money[cat]! - again, `${lean} with a calling`).toBe(visitorPennies(s));
    }
  }, 120_000);

  it('shows them walking to the landmark by day, view only, and nobody in a valley without one', () => {
    for (const lean of ['garden', 'shrine', 'river'] as const) {
      const s = joined(createWorld('hazel', standard(lean)));
      s.time.connected = [0];
      const ctx = createTickCtx(s);
      // Day 2, noon (the clock starts at 06:00).
      while (s.tick < (2 * 24 + 6) * TICKS_PER_HOUR) advanceTo(s, s.lastTurn + 1, ctx);
      const hash = hashState(s);
      let out = new Float32Array(AGENT_STRIDE * 4);
      const rows = writeDayVisitorRows(s, out, 0, (n) => (out = new Float32Array(n * AGENT_STRIDE * 2)));
      expect(hashState(s), lean).toBe(hash);
      if (lean === 'river') {
        expect(rows.n).toBe(0);
        continue;
      }
      expect(rows.n, lean).toBeGreaterThanOrEqual(2);
      for (let k = 0; k < rows.n; k++) {
        expect(rows.out[k * AGENT_STRIDE], lean).toBe(DAY_VISITOR_ID_BASE + k);
        expect(rows.out[k * AGENT_STRIDE + 7]! & AgentFlags.visitor, lean).toBeTruthy();
      }
    }
  }, 120_000);
});
