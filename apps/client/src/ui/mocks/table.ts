// A card on the table for component tests and pictures: lines as the sim deals them, filled in from the
// little a test cares about.
import type { TableLine, TableView } from '@qoti/sim';

/** One line, sentences and all; whatever is given wins. */
export function mockLine(over: Partial<TableLine> & Pick<TableLine, 'key' | 'lane'>): TableLine {
  return {
    weight: 50,
    text: 'Fourteen people walked Mill Lane in the dark last night.',
    closes: 'A lantern anywhere on it.',
    day: 3,
    since: 14_400,
    from: 900,
    ...over,
  };
}

export function mockTable(
  lines: readonly (Partial<TableLine> & Pick<TableLine, 'key' | 'lane'>)[],
  over: Partial<TableView> = {},
): TableView {
  const dealt = lines.map(mockLine);
  return {
    day: 3,
    lines: dealt,
    clear: dealt.length > 0 && dealt.every((l) => l.done !== undefined),
    clearDays: 0,
    opened: [],
    ...over,
  };
}

/** The card of an ordinary morning: a lantern, the firewood and the Charter. */
export const mockCard: TableView = mockTable([
  {
    key: 'street:dark.60',
    lane: 'hearth',
    about: 'light',
    ref: { kind: 'tile', tile: 48 * 192 + 53, radius: 4 },
  },
  {
    key: 'larder:fuel',
    lane: 'ledger',
    about: 'fuel',
    text: 'There is firewood for four more days, and nine of them are winter.',
    closes: 'Buy some in, or send two more to the woods.',
    ref: { kind: 'panel', panel: 'balances', page: 'fuel' },
  },
  {
    key: 'charter:residents',
    lane: 'both',
    text: 'The Village Charter is eight neighbors away.',
    closes: 'Homes zoned along a street, with a well not too far off.',
    value: 22,
    target: 30,
    ref: { kind: 'tool', tool: 'zone', variant: 'homes-low' },
  },
]);
