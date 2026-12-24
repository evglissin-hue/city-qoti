import type { DraftView } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { mockDraft } from '../mocks/hand';
import { draftPoses, keptPlaces, laidPose, type Pose, seasonPoses, type Stage, stageFor } from './poses';
import { tableOf } from './tableState';

/** The windows a table is likely to be laid in: its height is the window's less the edge's 50 px. */
const WINDOWS = [
  [1024, 768],
  [1280, 720],
  [1280, 800],
  [1440, 900],
  [1920, 1080],
  [2560, 1440],
] as const;

const NO = { mine: null, theirs: null };
const ids = (d: DraftView) => d.faces.map((f) => f.card);
const at = (poses: Map<string, Pose>, where: Pose['at']) => [...poses.values()].filter((p) => p.at === where);
const box = (p: Pose, s: Stage) => ({
  left: p.x - (s.cw * p.size) / 2,
  right: p.x + (s.cw * p.size) / 2,
  top: p.y - (s.ch * p.size) / 2,
  bottom: p.y + (s.ch * p.size) / 2,
});

const LATER = mockDraft({
  round: 3,
  hands: [
    ['tools-down', 'hill-fair'],
    ['dry-summer', 'night-market'],
  ],
  kept: [
    ['goose', 'open-doors'],
    ['players', 'two-ends'],
  ],
});

describe('where the cards lie', () => {
  it.each(WINDOWS)('shows a whole hand and everything kept at %i by %i', (w, h) => {
    const s = stageFor(w, h - 50, 16);
    const hand = at(draftPoses(tableOf(mockDraft(), 0), ids(mockDraft()), 0, s, NO), 'hand');
    expect(hand).toHaveLength(4);
    for (const [i, p] of hand.entries()) {
      const b = box(p, s);
      expect(b.left).toBeGreaterThanOrEqual(0);
      expect(b.bottom).toBeLessThanOrEqual(s.h + 8);
      expect(b.top).toBeGreaterThan(s.far * 0.8);
      expect(p.up).toBe(true);
      if (i > 0) expect(b.left).toBeGreaterThan(box(hand[i - 1]!, s).right);
    }
    const last = box(hand[3]!, s).right;
    for (const p of keptPlaces(s)) {
      const b = box(p, s);
      expect(b.right).toBeLessThanOrEqual(s.w);
      expect(b.top).toBeGreaterThanOrEqual(0);
      expect(b.bottom).toBeLessThanOrEqual(s.h);
      // Beside the hand, or above it on a narrow table: never on it.
      if (s.column) expect(b.left).toBeGreaterThanOrEqual(last);
      else expect(b.bottom).toBeLessThanOrEqual(Math.min(...hand.map((c) => box(c, s).top)) + 1);
    }
  });

  it('has a place for every card dealt, whatever has been chosen', () => {
    const s = stageFor(1280, 750, 16);
    for (const d of [
      mockDraft(),
      mockDraft({ picked: ['goose', null] }),
      mockDraft({ picked: [null, 'players'] }),
      mockDraft({ picked: ['goose', 'players'] }),
      LATER,
      { ...LATER, picked: ['hill-fair', null] as DraftView['picked'] },
    ])
      for (const side of [0, 1] as const) {
        const poses = draftPoses(tableOf(d, side), ids(d), side, s, NO);
        expect([...poses.keys()].sort()).toEqual(ids(d));
        // Whatever is in the other hand is never face up on this side of it.
        for (const card of [...d.hands[1 - side]!, ...d.kept[1 - side]!])
          expect(poses.get(card)!.up, card).toBe(false);
      }
  });

  it('puts the rest of a hand on a pile once one is kept, and takes it up again', () => {
    const s = stageFor(1280, 750, 16);
    const d = mockDraft({ picked: ['goose', null] });
    const poses = draftPoses(tableOf(d, 0), ids(d), 0, s, NO);
    expect(poses.get('goose')!.at).toBe('kept');
    expect(at(poses, 'pile')).toHaveLength(3);
    expect(at(poses, 'hand')).toHaveLength(0);
    const again = { ...tableOf(d, 0), mine: { ...tableOf(d, 0).mine, picked: null } };
    expect(at(draftPoses(again, ids(d), 0, s, NO), 'hand')).toHaveLength(4);
  });

  it('lifts the card that is up, on either side of the table', () => {
    const s = stageFor(1280, 750, 16);
    const d = mockDraft();
    const flat = draftPoses(tableOf(d, 0), ids(d), 0, s, NO);
    const up = draftPoses(tableOf(d, 0), ids(d), 0, s, { mine: 'goose', theirs: 2 });
    expect(up.get('goose')!.y).toBeLessThan(flat.get('goose')!.y);
    expect(up.get('two-ends')).toEqual(flat.get('two-ends'));
    const theirs = d.hands[1][2]!;
    expect(up.get(theirs)!.y).toBeGreaterThan(flat.get(theirs)!.y);
  });

  it('lays the two the same way round on both screens, and clears the rest away', () => {
    const s = stageFor(1280, 750, 16);
    const d = mockDraft({
      round: 4,
      hands: [[], []],
      kept: [
        ['goose', 'open-doors', 'hill-fair'],
        ['players', 'two-ends', 'night-market'],
      ],
      picked: ['goose', 'players'],
    });
    for (const side of [0, 1] as const) {
      const poses = draftPoses(tableOf(d, side), ids(d), side, s, NO);
      expect(poses.get('goose')).toEqual(laidPose(s, 0, 'goose'));
      expect(poses.get('players')).toEqual(laidPose(s, 1, 'players'));
      expect(at(poses, 'drawer')).toHaveLength(6);
    }
  });

  it.each(WINDOWS)('has room for the season at %i by %i', (w, h) => {
    const s = stageFor(w, h - 50, 16);
    const laid = seasonPoses(['goose', 'players'], s);
    const boxes = laid.map(({ pose }) => box(pose, s));
    expect(boxes[0]!.left).toBeGreaterThanOrEqual(0);
    expect(laid[1]!.slip.left + laid[1]!.slip.width).toBeLessThanOrEqual(s.w);
    expect(laid[0]!.slip.left).toBeGreaterThanOrEqual(boxes[0]!.right);
    expect(laid[0]!.slip.left + laid[0]!.slip.width).toBeLessThanOrEqual(boxes[1]!.left);
    for (const b of boxes) expect(b.bottom).toBeLessThanOrEqual(s.h);
  });
});
