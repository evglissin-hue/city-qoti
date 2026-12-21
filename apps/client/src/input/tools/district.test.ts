// The district brush: paint, erase, a new district on the lowest free id, one undo a gesture.
import { content } from '@qoti/content';
import { MAP_SIZE, type Command, type DistrictView } from '@qoti/sim';
import { signal } from '@preact/signals';
import { describe, expect, it } from 'vitest';
import { Mirror } from '../../state/mirror';
import { mockView } from '../../ui/mocks/session';
import type { ToolContext } from '../context';
import type { PointerInfo } from '../tool';
import { lowestFreeDistrictId, renameDistrict } from '../districts';
import { districtTool } from './district';

const row = (id: number, name = `District ${id}`): DistrictView => ({
  id,
  name,
  drawnBy: 0,
  policy: null,
  style: null,
  era: 'old',
  tiles: 0,
});

function rig(opts: { mode?: 'standard' | 'sandbox'; rank?: 'hamlet' | 'town' } = {}) {
  const mirror = new Mirror();
  const view = mockView();
  mirror.load({
    ...view,
    settings: { ...view.settings, mode: opts.mode ?? 'sandbox' },
    town: { ...view.town!, rank: opts.rank ?? 'town' },
  });
  const sent: Command[] = [];
  const toasts: string[] = [];
  const groups: [number, string][] = [];
  const marks: unknown[] = [];
  const brush = signal<number | 'new' | 'erase'>('new');
  const ctx = {
    mirror,
    render: { setGhost: () => {}, highlight: (a: unknown) => marks.push(a) },
    submit: (cmd: Command) => {
      sent.push(cmd);
      return sent.length;
    },
    ui: {
      toast: (t: string) => toasts.push(t),
      districtBrush: brush,
      groupNext: (n: number, label: string) => groups.push([n, label]),
    },
  } as unknown as ToolContext;
  const tool = districtTool(ctx);
  /** Districts as the sim would hold them: rows, and each given tile set in the layer. */
  const draw = (id: number, tiles: [number, number][]) => {
    for (const [x, z] of tiles) mirror.layers.district![z * MAP_SIZE + x] = id;
    mirror.layerRevision++;
    mirror.districts.value = [...mirror.districts.value.filter((d) => d.id !== id), row(id)].sort(
      (a, b) => a.id - b.id,
    );
  };
  return { mirror, sent, toasts, groups, marks, brush, tool, draw };
}

const at = (x: number, z: number, shiftKey = false): PointerInfo => ({
  clientX: 0,
  clientY: 0,
  button: 0,
  buttons: 1,
  shiftKey,
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  tile: { x, z, fx: x * 256 + 128, fz: z * 256 + 128, h: 2 },
});

function drag(tool: ReturnType<typeof rig>['tool'], a: [number, number], b: [number, number], shift = false) {
  tool.pointerDown!(at(a[0], a[1], shift));
  tool.pointerMove!(at(b[0], b[1], shift));
  tool.pointerUp!(at(b[0], b[1], shift));
}

describe('the district brush', () => {
  it('has a button of its own in the Ledger and washes the districts while out', () => {
    const { tool } = rig();
    expect(tool).toMatchObject({ id: 'district', lane: 'ledger', icon: 'district', label: 'Districts' });
    expect(tool.overlay!()).toBe('districts');
    expect(tool.order).toBeGreaterThan(20);
    expect(tool.order).toBeLessThan(33);
  });

  it('is hidden before Town rank in a standard valley, and always there in a creative one', () => {
    expect(rig({ mode: 'standard', rank: 'hamlet' }).tool.hidden!()).toBe(true);
    expect(rig({ mode: 'standard', rank: 'town' }).tool.hidden!()).toBe(false);
    expect(rig({ mode: 'sandbox', rank: 'hamlet' }).tool.hidden!()).toBe(false);
  });

  it('draws a new district on the lowest free id, then selects it', () => {
    const { sent, brush, tool, draw } = rig();
    draw(1, [[5, 5]]);
    draw(3, [[6, 5]]);
    drag(tool, [10, 10], [11, 11]);
    expect(sent).toEqual([
      {
        t: 'district.paint',
        id: 2,
        tiles: [
          [10, 10],
          [11, 10],
          [10, 11],
          [11, 11],
        ],
      },
    ]);
    expect(brush.value).toBe(2);
  });

  it('adds to the selected district, sending only the tiles that would change', () => {
    const { sent, brush, tool, draw } = rig();
    draw(1, [[10, 10]]);
    brush.value = 1;
    drag(tool, [10, 10], [12, 10]);
    expect(sent).toEqual([
      {
        t: 'district.paint',
        id: 1,
        tiles: [
          [11, 10],
          [12, 10],
        ],
      },
    ]);
  });

  it('erases only tiles that are in a district, with Shift too', () => {
    const { sent, brush, tool, draw } = rig();
    draw(1, [[10, 10]]);
    draw(2, [[12, 10]]);
    brush.value = 'erase';
    drag(tool, [9, 10], [13, 10]);
    expect(sent).toEqual([
      {
        t: 'district.paint',
        id: 0,
        tiles: [
          [10, 10],
          [12, 10],
        ],
      },
    ]);
    sent.length = 0;
    brush.value = 1;
    drag(tool, [10, 10], [10, 10], true);
    expect(sent).toEqual([{ t: 'district.paint', id: 0, tiles: [[10, 10]] }]);
  });

  it('sends nothing, and says so, when nothing would change', () => {
    const { sent, toasts, brush, tool, draw } = rig();
    draw(1, [[10, 10]]);
    brush.value = 1;
    drag(tool, [10, 10], [10, 10]);
    brush.value = 'erase';
    drag(tool, [20, 20], [22, 22]);
    expect(sent).toEqual([]);
    expect(toasts).toEqual(['That is already District 1.', 'Nothing there belongs to a district.']);
  });

  it('cuts a big box into commands of 256 tiles and makes them one undo', () => {
    const { sent, groups, tool } = rig();
    drag(tool, [10, 10], [29, 29]);
    expect(sent.map((c) => (c as { tiles: unknown[] }).tiles.length)).toEqual([256, 144]);
    expect(new Set(sent.map((c) => (c as { id: number }).id))).toEqual(new Set([1]));
    expect(groups).toEqual([[2, 'the new district']]);
  });

  it('will not draw past the most districts, and says why', () => {
    const { sent, toasts, tool, draw } = rig();
    for (let id = 1; id <= content.districts.max; id++) draw(id, [[id, 3]]);
    expect(lowestFreeDistrictId(rig().mirror.districts.value)).toBe(1);
    drag(tool, [50, 50], [51, 51]);
    expect(sent).toEqual([]);
    expect(toasts).toEqual([expect.stringContaining(String(content.districts.max))]);
  });

  it('falls back to a new district when the selected one goes, and inks its edge while out', () => {
    const { marks, brush, tool, draw, mirror } = rig();
    draw(1, [
      [10, 10],
      [11, 10],
    ]);
    brush.value = 1;
    tool.enter!();
    expect(marks.at(-1)).toEqual({
      tiles: [
        [10, 10],
        [11, 10],
      ],
      outline: true,
      tone: 'ledger',
    });
    mirror.layers.district!.fill(0);
    mirror.districts.value = [];
    expect(brush.value).toBe('new');
    expect(marks.at(-1)).toBeNull();
    draw(2, [[20, 20]]);
    brush.value = 2;
    expect(marks.at(-1)).toMatchObject({ tiles: [[20, 20]], outline: true });
    tool.exit!();
    expect(marks.at(-1)).toBeNull();
    const count = marks.length;
    brush.value = 'new';
    expect(marks.length).toBe(count);
  });

  it('renames through a question, and an empty answer does nothing', async () => {
    const sent: Command[] = [];
    const asked: string[][] = [];
    const ask = (answer: string | null) => (title: string, placeholder: string) => {
      asked.push([title, placeholder]);
      return Promise.resolve(answer);
    };
    const submit = (c: Command) => sent.push(c);
    await renameDistrict(ask('  The  Cut '), submit, { id: 2, name: 'District 2' });
    await renameDistrict(ask(''), submit, { id: 2, name: 'District 2' });
    await renameDistrict(ask(null), submit, { id: 2, name: 'District 2' });
    expect(sent).toEqual([{ t: 'district.rename', id: 2, name: 'The Cut' }]);
    expect(asked[0]).toEqual(['Rename District 2', 'District 2']);
  });
});
