// @vitest-environment happy-dom
// The walk's session side (app/walk.ts): input on the valley gives the view back while the
// interface's buttons do not, a stay indoors offers someone else who is out, a hand over picks a
// person at the same place, and nothing is ever sent to the other seat.
import { signal } from '@preact/signals';
import { AGENT_STRIDE, AgentField } from '@qoti/sim';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { WalkPhase } from '../input/walk';
import type { Session } from './session';
import { checkWalk, handOverWalk, stopWalk, toggleWalk, walkUi } from './walk';

interface Walking {
  id: number;
  phase: WalkPhase;
  inPhase: number;
  at: { x: number; z: number } | null;
}

function agents(rows: [id: number, x: number, z: number][]): Float32Array {
  const L = new Float32Array(rows.length * AGENT_STRIDE);
  rows.forEach(([id, x, z], i) => {
    L[i * AGENT_STRIDE + AgentField.id] = id;
    L[i * AGENT_STRIDE + AgentField.x] = x;
    L[i * AGENT_STRIDE + AgentField.z] = z;
  });
  return L;
}

function makeSession(opts: { place?: (tile: number) => string | undefined } = {}) {
  const canvas = document.createElement('canvas');
  document.body.append(canvas);
  const saved = { x: 50, z: 60, yaw: 0.5, pitch: 0.8, distance: 70 };
  let walking: Walking | null = null;
  const restoreView = vi.fn();
  const renderer = {
    canvas,
    rig: { saveView: () => ({ ...saved }), restoreView },
    walkWith: vi.fn((id: number | null) => {
      walking = id === null ? null : { id, phase: 'walk', inPhase: 0, at: { x: 10.5, z: 10.5 } };
    }),
    get walking() {
      return walking;
    },
  };
  const residents = new Map<number, { given: string; stage: string }>([
    [1, { given: 'Basil', stage: 'adult' }],
    [2, { given: 'Campion', stage: 'adult' }],
    [3, { given: 'Pip', stage: 'child' }],
    [4, { given: 'Marina', stage: 'elder' }],
  ]);
  const mirror = {
    residents,
    buildings: new Map(),
    agents: { latest: agents([]) },
    get folk() {
      return this.agents.latest;
    },
    placeAt: (tile: number) => {
      const id = opts.place?.(tile);
      return id ? { id } : undefined;
    },
  };
  const submit = vi.fn();
  const send = vi.fn();
  const session = {
    renderer,
    mirror,
    ui: { following: signal<number | null>(null), selection: signal<unknown>(null) },
    inspect: vi.fn(async () => ({ friends: [] })),
    submit,
    connection: { send },
  } as unknown as Session;
  const setWalking = (w: Partial<Walking>) => {
    walking = { ...walking!, ...w };
  };
  return { session, renderer, mirror, restoreView, saved, submit, send, canvas, setWalking };
}

afterEach(() => {
  walkUi.value = null;
  document.body.innerHTML = '';
});

describe('P7F: walking with a villager, the session side', () => {
  it('a press on the valley gives the view back exactly; the card and strip buttons do not', () => {
    const t = makeSession();
    toggleWalk(t.session, 1);
    expect(t.renderer.walkWith).toHaveBeenLastCalledWith(1, null);
    expect(t.session.ui.following.value).toBe(1);
    expect(walkUi.value?.id).toBe(1);

    const button = document.createElement('button');
    document.body.append(button);
    button.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(walkUi.value?.id).toBe(1);
    expect(t.restoreView).not.toHaveBeenCalled();

    t.canvas.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(walkUi.value).toBeNull();
    expect(t.renderer.walkWith).toHaveBeenLastCalledWith(null);
    expect(t.restoreView).toHaveBeenCalledWith(t.saved);
    expect(t.session.ui.following.value).toBeNull();
  });

  it('any key gives the view back too, and a wheel on the valley does', () => {
    const t = makeSession();
    toggleWalk(t.session, 1);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'w' }));
    expect(walkUi.value).toBeNull();
    expect(t.restoreView).toHaveBeenCalledTimes(1);
    toggleWalk(t.session, 1);
    t.canvas.dispatchEvent(new Event('wheel', { bubbles: true }));
    expect(walkUi.value).toBeNull();
    expect(t.restoreView).toHaveBeenCalledTimes(2);
  });

  it('offers someone else who is out once the villager has stayed in a moment', () => {
    const t = makeSession();
    toggleWalk(t.session, 1);
    (t.mirror.agents as { latest: Float32Array }).latest = agents([
      [3, 11, 10], // a child, nearest
      [2, 13, 10],
      [4, 30, 10],
    ]);
    t.setWalking({ phase: 'door', inPhase: 1, at: { x: 10, z: 10 } });
    checkWalk(t.session);
    expect(walkUi.value?.offer).toBeNull();
    t.setWalking({ inPhase: 5 });
    checkWalk(t.session);
    expect(walkUi.value?.offer).toBe(2);
    // Taking the offer walks on with them.
    handOverWalk(t.session, 2);
    expect(t.renderer.walkWith).toHaveBeenLastCalledWith(2, null);
    expect(t.session.ui.following.value).toBe(2);
    // The view kept is still the player's own, from before the first walk.
    stopWalk(t.session);
    expect(t.restoreView).toHaveBeenCalledWith(t.saved);
  });

  it('hands over to a person at the same place while they sit', () => {
    const N = 192;
    const t = makeSession({ place: (tile) => (tile % N >= 8 && tile % N <= 14 ? 'seats:3' : undefined) });
    toggleWalk(t.session, 1);
    (t.mirror.agents as { latest: Float32Array }).latest = agents([
      [1, 10.5, 10.5],
      [4, 13.5, 10.5], // at the place
      [2, 40.5, 10.5], // elsewhere
    ]);
    t.setWalking({ phase: 'walk', at: { x: 10.5, z: 10.5 } });
    checkWalk(t.session);
    expect(walkUi.value?.handOver).toEqual([]);
    t.setWalking({ phase: 'linger' });
    checkWalk(t.session);
    expect(walkUi.value?.handOver).toEqual([4]);
  });

  it('sends nothing to the other seat', () => {
    const t = makeSession();
    toggleWalk(t.session, 1);
    t.setWalking({ phase: 'linger' });
    checkWalk(t.session);
    handOverWalk(t.session, 2);
    t.canvas.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(t.submit).not.toHaveBeenCalled();
    expect(t.send).not.toHaveBeenCalled();
  });
});
