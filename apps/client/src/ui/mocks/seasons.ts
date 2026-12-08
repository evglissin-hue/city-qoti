// Mock I3 views for UI work (C5.0), built from the sim's winter and threat fixtures
// (packages/sim/test/fixtures/winter.ts and threat.ts) with the sim's own view builders, so ids,
// names and numbers match the live ?debug&fixture=winter and =raid valleys exactly. On top: a little
// history the fixtures cannot have yet (a season report, a festival result, a raid's card, a
// commission and a boat, a guide step). C5F builds the I3 pages against these first.
import { content } from '@qoti/content';
import {
  buildView,
  commissionView,
  inspect,
  type InspectKind,
  type InspectResult,
  type ViewSnapshot,
  dockView,
  festivalView,
  fieldGuideEntryView,
  guideView,
  raidResultView,
  raidView,
  renownView,
  seasonCardView,
  threatView,
  trialView,
  watchView,
  weatherView,
  type CommissionView,
  type DockView,
  type FestivalResultView,
  type FestivalView,
  type FieldGuideEntryView,
  type GuideView,
  type RaidResultView,
  type RaidView,
  type RenownView,
  type SeasonCardView,
  type SeasonReportView,
  type ThreatView,
  type TrialView,
  type WatchView,
  type WeatherView,
} from '@qoti/sim';
import { raidAtDusk, threatFixture } from '../../../../../packages/sim/test/fixtures/threat';
import { winterFixture } from '../../../../../packages/sim/test/fixtures/winter';

const winter = winterFixture();
const w = winter.state;
const threat = threatFixture();
const dusk = raidAtDusk();

// History the fixtures lack: a commission offered, a boat moored before the ice, a captive.
w.commissions.list.push({
  id: w.nextId++,
  def: 'millhaven-furniture',
  from: 'millhaven',
  status: 'offered',
  offeredTick: w.tick - 4800,
  deadlineTick: 0,
  progress: 0,
});
w.dock.boats.push({
  id: w.nextId++,
  neighbor: 'millhaven',
  selling: [[content.goodIndex.get('grain')!, 20]],
  buying: [[content.goodIndex.get('bread')!, 10]],
  arriveTick: w.tick - 9600,
  departTick: w.tick - 4800,
  tile: -1,
});
dusk.state.threats.captives.push(dusk.raiders[0]!);

export const winterIds = {
  households: winter.village.households,
  cold: winter.cold,
  watch: winter.watch,
  bathHouse: winter.bathHouse,
  watchHouse: winter.watchHouse,
};
export const threatIds = {
  gate: threat.gate,
  watchtower: threat.watchtower,
  watchHouse: threat.watchHouse,
  raiders: dusk.raiders,
};

export const mockSeasonCard: SeasonCardView = seasonCardView(w);
export const mockWeather: WeatherView = weatherView(w);
export const mockFestival: FestivalView = festivalView(w);
export const mockRenown: RenownView = renownView(w);
export const mockCommissions: CommissionView[] = w.commissions.list.map(commissionView);
export const mockDock: DockView = dockView(w);
export const mockFieldGuide: FieldGuideEntryView[] = w.nature.guide.map(fieldGuideEntryView);
export const mockTrial: TrialView = trialView(w)!;
export const mockWinterWatch: WatchView = watchView(w);
export const mockThreat: ThreatView = threatView(threat.state);
export const mockWatch: WatchView = watchView(threat.state);
export const mockRaid: RaidView = raidView(dusk.state)!;
export const mockRaidResult: RaidResultView = {
  ...raidResultView({
    tick: dusk.state.tick + 1200,
    band: 'medium',
    side: 'n',
    stolen: 6,
    captured: 2,
    repelled: true,
  }),
  stolen: [['bread', 6]],
  damage: 12,
  renown: 3,
  morale: 8,
};

export const mockFestivalResult: FestivalResultView = {
  festival: 'harvest-supper',
  season: 2,
  year: 1,
  attendance: 52,
  joy: { site: 70, variety: 55, menu: 80, music: 40, twist: 65 },
  stars: 4,
  twist: 'harvest-display',
};

export const mockSeasonReport: SeasonReportView = {
  season: 2,
  year: 1,
  hearth: [
    {
      track: 'festival',
      text: 'The Harvest Supper earned four stars. The marrow is still talked about.',
      value: 4,
    },
    { track: 'nature', text: 'A robin moved into the hedge by the well.', value: 1 },
  ],
  ledger: [
    { track: 'weather', text: 'An early frost took a third of the grain still in the fields.', value: 12 },
    { track: 'threat', text: 'No raid this season. The Watch practiced looking stern.' },
  ],
};

/** R2D: the same report with the joint lines R2C adds (`together`), crediting Ada and Bo. */
export const mockSeasonReportCross = {
  ...mockSeasonReport,
  together: [
    {
      text: "Ada's lantern walk brought 34 folk past Bo's pie stall: 21 coins.",
      track: 'evening',
      seats: [0, 1],
    },
    {
      text: 'Three gaps closed this season. Bo closed two of them before breakfast.',
      track: 'evening',
      seats: [1],
    },
  ],
} satisfies SeasonReportView;

/** P8A: the guide's lists as the sim sends them, the lane and the footpath just ticked. */
const mockGuideTasks = (guideView(w).tasks ?? []).map((t) =>
  t.id === 'lane-to-gate' || t.id === 'first-path' ? { ...t, done: true } : t,
);
export const mockGuide: GuideView = {
  ...guideView(w),
  step: mockGuideTasks.filter((t) => t.done).length,
  of: mockGuideTasks.filter((t) => !t.skipped).length,
  id: 'first-homes',
  lens: 'ledger',
  letter: content.guide.steps.find((s) => s.id === 'first-homes')?.letter ?? '',
  hint: 'Homes zoned beside a road, and two homes built on their lots.',
  point: { tool: 'zone' },
  done: mockGuideTasks.map((t) => t.done),
  tasks: mockGuideTasks,
  fresh: ['lane-to-gate', 'first-path'],
  over: false,
};

/** C5F: the whole winter and raid valleys as views, for panels that read the Mirror. */
export const mockWinterView: ViewSnapshot = buildView(w);
export const mockRaidView: ViewSnapshot = buildView(dusk.state);
export const mockThreatView: ViewSnapshot = buildView(threat.state);

/** C5F: inspect answers from the fixtures through the sim's own builders. */
export function seasonsInspect(
  which: 'winter' | 'raid' | 'threat',
  kind: InspectKind,
  id: number,
): InspectResult {
  return inspect(which === 'winter' ? w : which === 'raid' ? dusk.state : threat.state, kind, id);
}
