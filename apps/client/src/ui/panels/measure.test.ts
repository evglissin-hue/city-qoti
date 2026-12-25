// @vitest-environment happy-dom
import { signal } from '@preact/signals';
import { h } from 'preact';
import { act } from 'preact/test-utils';
import { createPatternArray } from '@qoti/art';
import { afterEach, describe, expect, it } from 'vitest';
import {
  MEASURE_HOUR,
  MEASURE_NIGHT_HOUR,
  MEASURE_NIGHT_PRESETS,
  measureMarkdown,
  measureOptionsFromQuery,
  measureRowCount,
  measureSeconds,
  MEASURE_PRESETS,
  MEASURE_SCENES,
  perfTable,
  type PerfPart,
  type PerfRow,
} from '../../app/perf';
import type { Session } from '../../app/session';
import { mount, settle } from '../test/dom';
import { MEASURE_COPY } from './measureCopy';
import { estimateText, MeasurePanel, MeasureTable, measureState, openMeasure } from './Measure';

const part = (frameAvg: number, gpu: number | null): PerfPart => ({
  frames: 100,
  frameAvg,
  frameP95: frameAvg * 1.5,
  gpuAvg: gpu,
  gpuP95: gpu === null ? null : gpu * 2,
  draws: 140,
  triangles: 1_250_000,
  modes: { moving: 1, still: 2, idle: 90, sample: 0 },
  shadowRenders: 1,
});

const rows: PerfRow[] = MEASURE_SCENES.flatMap((scene) => [
  ...MEASURE_PRESETS.map((quality, i) => ({
    scene,
    quality,
    hour: MEASURE_HOUR,
    moving: part(10 + i, 4),
    idle: part(2, null),
  })),
  ...MEASURE_NIGHT_PRESETS.map((quality, i) => ({
    scene,
    quality,
    hour: MEASURE_NIGHT_HOUR,
    moving: part(20 + i, 6),
    idle: part(3, null),
  })),
]);

const machine = {
  browser: 'Mozilla/5.0 test',
  screen: [1440, 900] as [number, number],
  pixelRatio: 2,
  gpu: 'Test GPU',
  build: 'abc-dev',
};

describe('Measure this laptop', () => {
  afterEach(() => {
    measureState.value = { k: 'closed' };
    document.body.innerHTML = '';
  });

  it('runs eighteen rows: four presets by day and Medium and High at night, in three scenes', () => {
    expect(MEASURE_HOUR).toBe(11);
    expect(MEASURE_NIGHT_HOUR).toBe(22);
    expect(MEASURE_NIGHT_PRESETS).toEqual(['medium', 'high']);
    expect(measureRowCount()).toBe(18);
    expect(rows).toHaveLength(18);
  });

  it('estimates a full run honestly, and a quick one as about a minute', () => {
    const full = measureSeconds();
    expect(full).toBeGreaterThan(6 * 60);
    expect(full).toBeLessThan(8.5 * 60);
    expect(estimateText(full)).toMatch(/^about [7-8] minutes$/);
    expect(estimateText(measureSeconds({ move: 1, rest: 1, settle: 0.5, settleMax: 4, still: 0.5 }))).toBe(
      'about a minute',
    );
    expect(estimateText(80)).toBe('about a minute');
  });

  it('copies a line on the machine and the Markdown table', () => {
    const text = measureMarkdown(perfTable(rows), machine);
    const lines = text.split('\n');
    expect(lines[0]).toContain('Test GPU');
    expect(lines[0]).toContain('1440 x 900 at 2x');
    expect(lines[0]).toContain('build abc-dev');
    expect(lines[0]).toContain('11:00 (day rows) and 22:00 (night rows');
    // The pattern array's load time rides along once this page has made one.
    createPatternArray();
    expect(measureMarkdown(perfTable(rows), machine).split('\n')[0]).toMatch(
      /pattern array \d+ ms at load\.$/,
    );
    expect(text).toContain('| Scene | Preset | Hour | Moving frame ms (avg / p95) |');
    expect(lines.filter((l) => l.startsWith('| village |'))).toHaveLength(6);
    expect(lines.filter((l) => l.startsWith('| village | medium | 22:00 |'))).toHaveLength(1);
    // Rows that carry no hour (v1-perf, v2-perf) keep V1's columns.
    const plain = perfTable(rows.map(({ hour: _hour, ...r }) => r));
    expect(plain).toContain('| Scene | Preset | Moving frame ms (avg / p95) |');
  });

  it('V4.0: gives the still frame its own column where a row has a still part', async () => {
    const withStill: PerfRow[] = rows.map((r) =>
      r.quality === 'low' ? r : { ...r, still: { ...part(30, 9), draws: 210 } },
    );
    const table = perfTable(withStill);
    expect(table).toContain('| Still frame GPU ms (avg / p95), draws |');
    expect(table).toContain('| 9.0 / 18.0, 210 |');
    // Low has no still-frame cache, so no still part.
    expect(table.split('\n').find((l) => l.startsWith('| valley | low |'))).toMatch(/\| n\/a \|$/);
    // Without any still part the table keeps its columns (v1-perf to v3-perf, older runs).
    expect(perfTable(rows)).not.toContain('Still frame');
    const m = await mount(h(MeasureTable, { rows: withStill }));
    expect(m.text()).toContain('9.0 / 18.0');
    m.unmount();
  });

  it('shows the table: one row each, GPU n/a where the browser has no timer', async () => {
    const m = await mount(h(MeasureTable, { rows }));
    expect(m.root.querySelectorAll('[data-testid="measure-row"]')).toHaveLength(18);
    expect(m.text()).toContain('22:00');
    expect(m.text()).toContain('Village showcase');
    expect(m.text()).toContain('10.0 / 15.0');
    expect(m.text()).toContain('2.0 / 3.0n/a');
    expect(m.text()).not.toContain('n/a / n/a');
    expect(m.text()).toContain('1.25 M');
    m.unmount();
  });

  it('says n/a for a part that caught no frames, never zeros that look measured', async () => {
    const empty: PerfPart = { ...part(0, null), frames: 0, frameP95: 0, draws: 0, triangles: 0 };
    const m = await mount(h(MeasureTable, { rows: [{ ...rows[0]!, moving: empty, idle: empty }] }));
    const cells = [...m.root.querySelectorAll('[data-testid="measure-row"] td')].map((td) => td.textContent);
    expect(cells[2]).toBe('11:00');
    // The still frame's column too (n/a: this row has no still part).
    expect(cells.slice(3)).toEqual(['n/a', 'n/a', 'n/a', 'n/a', 'n/a', 'n/a', 'n/a']);
    m.unmount();
  });

  it('asks first with the estimate, lists kept runs, and Escape closes the card', async () => {
    const session = {
      target: { valleyId: 'b'.repeat(32), seat: 0, token: 't', mode: 'solo' },
      seat: 0,
      renderer: null,
      mirror: { seats: signal([]) },
      ui: { settingsOpen: signal(true) },
    } as unknown as Session;
    openMeasure(session);
    expect(session.ui.settingsOpen.value).toBe(false);
    const m = await mount(h(MeasurePanel, { session }));
    expect(m.get('measure-estimate').textContent).toContain('minutes');
    expect(m.get('measure-estimate').textContent).toContain('comes back exactly as it was');
    expect(m.get('measure-kept').textContent).toContain(MEASURE_COPY.keptNone);
    // No valley on screen: nothing to measure yet.
    expect((m.get('measure-start') as HTMLButtonElement).disabled).toBe(true);
    await act(() => {
      dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    await settle();
    expect(measureState.value.k).toBe('closed');
    expect(m.find('measure')).toBeNull();
    m.unmount();
  });

  it('reads the e2e parameter: players get the full run, quick and smoke shorten it', () => {
    expect(measureOptionsFromQuery('')).toBeNull();
    expect(measureOptionsFromQuery('?measure=quick')).toBeNull();
    expect(measureOptionsFromQuery('?debug&measure=slow')).toBeNull();
    const quick = measureOptionsFromQuery('?debug&measure=quick')!;
    expect(quick.move).toBe(1);
    expect(quick.presets).toBeUndefined();
    const smoke = measureOptionsFromQuery('?debug&measure=smoke')!;
    expect(smoke.move).toBe(1);
    expect(smoke.presets).toEqual(['medium']);
    expect(smoke.nightPresets).toEqual(['medium']);
    expect(measureRowCount(smoke.presets, smoke.nightPresets)).toBe(6);
    expect(measureSeconds(smoke)).toBeLessThan(measureSeconds(quick));
    expect(estimateText(measureSeconds(smoke))).toBe('under a minute');
  });

  it('writes no em dashes', () => {
    const all = Object.values(MEASURE_COPY)
      .map((v) => (typeof v === 'function' ? (v as (...a: string[]) => string)('x', 'y') : v))
      .join(' ');
    expect(all).not.toContain('—');
  });
});
