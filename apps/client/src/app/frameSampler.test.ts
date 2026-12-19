import { describe, expect, it } from 'vitest';
import { FRAME_BUCKETS_MS, type FrameSampleInput } from '@qoti/protocol';
import {
  FRAME_GAP_MS,
  FRAME_SAMPLE_MIN_FRAMES,
  FRAME_SAMPLE_SECONDS,
  FrameSampler,
  bucketOf,
  type FrameMachine,
} from './frameSampler';

const machine = (): FrameMachine => ({
  build: 'abc1234',
  gpu: 'Test GPU',
  pixelRatio: 2,
  screen: [1440, 900],
});

function sampler(enabled = true) {
  const sent: FrameSampleInput[] = [];
  const s = new FrameSampler(
    (x) => sent.push(x),
    machine,
    () => enabled,
  );
  return { s, sent };
}

describe('frame times from ordinary play', () => {
  it('counts a frame into the bucket its milliseconds fall in', () => {
    expect(bucketOf(1)).toBe(0);
    expect(bucketOf(8)).toBe(0);
    expect(bucketOf(8.1)).toBe(1);
    expect(bucketOf(16.7)).toBe(2);
    expect(bucketOf(33.4)).toBe(6);
    expect(bucketOf(100)).toBe(FRAME_BUCKETS_MS.length - 1);
    expect(bucketOf(250)).toBe(FRAME_BUCKETS_MS.length);
  });

  it('sends one histogram per scene state, with the machine and the preset', () => {
    const { s, sent } = sampler();
    for (let i = 0; i < 200; i++) s.frame(16, 'moving', 'medium');
    for (let i = 0; i < 100; i++) s.frame(40, 'still', 'medium');
    for (let i = 0; i < 50; i++) s.frame(16, 'idle', 'medium');
    s.flush();
    expect(sent).toHaveLength(1);
    const x = sent[0]!;
    expect(x).toMatchObject({ build: 'abc1234', gpu: 'Test GPU', pixelRatio: 2, quality: 'medium' });
    expect(x.states.moving.frames).toBe(200);
    expect(x.states.moving.buckets[bucketOf(16)]).toBe(200);
    expect(x.states.still.buckets[bucketOf(40)]).toBe(100);
    expect(x.states.idle.frames).toBe(50);
    expect(x.states.moving.buckets).toHaveLength(FRAME_BUCKETS_MS.length + 1);
    expect(x.seconds).toBeCloseTo((200 * 16 + 100 * 40 + 50 * 16) / 1000, 1);
    expect(s.sent).toBe(1);
  });

  it('keeps a moment on a preset to itself, and starts again after a send', () => {
    const { s, sent } = sampler();
    for (let i = 0; i < FRAME_SAMPLE_MIN_FRAMES - 1; i++) s.frame(16, 'still', 'high');
    s.flush();
    expect(sent).toHaveLength(0);
    for (let i = 0; i < FRAME_SAMPLE_MIN_FRAMES; i++) s.frame(16, 'still', 'high');
    s.flush();
    s.flush();
    expect(sent).toHaveLength(1);
    expect(sent[0]!.states.still.frames).toBe(FRAME_SAMPLE_MIN_FRAMES);
  });

  it('starts a new sample when the preset changes', () => {
    const { s, sent } = sampler();
    for (let i = 0; i < FRAME_SAMPLE_MIN_FRAMES; i++) s.frame(20, 'moving', 'high');
    s.frame(20, 'moving', 'low');
    expect(sent).toHaveLength(1);
    expect(sent[0]!.quality).toBe('high');
  });

  it('sends on its own after five minutes of play', () => {
    const { s, sent } = sampler();
    const frames = (FRAME_SAMPLE_SECONDS * 1000) / 20;
    for (let i = 0; i < frames; i++) s.frame(20, 'still', 'medium');
    expect(sent).toHaveLength(1);
    expect(sent[0]!.seconds).toBe(FRAME_SAMPLE_SECONDS);
  });

  it('skips a hidden tab or a paused debugger, and sends nothing when the switch is off', () => {
    const { s, sent } = sampler();
    s.frame(FRAME_GAP_MS + 1, 'still', 'medium');
    s.frame(0, 'still', 'medium');
    s.frame(Number.NaN, 'still', 'medium');
    for (let i = 0; i < FRAME_SAMPLE_MIN_FRAMES; i++) s.frame(16, 'still', 'medium');
    s.flush();
    expect(sent[0]!.states.still.frames).toBe(FRAME_SAMPLE_MIN_FRAMES);

    const off = sampler(false);
    for (let i = 0; i < FRAME_SAMPLE_MIN_FRAMES * 2; i++) off.s.frame(16, 'still', 'medium');
    off.s.flush();
    expect(off.sent).toHaveLength(0);
  });
});
