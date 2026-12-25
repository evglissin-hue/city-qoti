// View builders. Their output never feeds back into state, so they may compute floats freely.
import { projectsDoneView, projectView, showView } from './community';
import { gatheringsView } from './gatherings';
import { suppliesView } from './supplies';
import { townBookView } from './townBook';
import {
  commissionView,
  dockView,
  festivalResultView,
  festivalView,
  fieldGuideEntryView,
  fieldGuideHintsView,
  guideView,
  raidView,
  renownView,
  seasonCardView,
  threatView,
  trialView,
  watchView,
  weatherView,
} from './seasons';
import { DEFAULT_SPEED, MAP_SIZE } from '../constants';
import type {
  Building,
  BuildingView,
  ClockView,
  Decor,
  DecorView,
  LayerName,
  Note,
  NoteView,
  SeatId,
  SeatView,
  ViewSnapshot,
  WorldState,
} from '../contracts';
import { LAYER_NAMES } from '../map/layers';
import { effectiveSpeed, isLingeringDusk } from '../speed';
import { calendar } from '../systems/clock/calendar';
import { SIM_VERSION } from '../version.generated';
import { content } from '@qoti/content';
import {
  achievementView,
  budgetView,
  chronicleView,
  householdView,
  patternView,
  residentView,
  runtimeView,
  stocksView,
  townView,
  wishView,
} from './hamlet';

import {
  charterView,
  innovationView,
  leversView,
  loansView,
  lotView,
  marketView,
  planView,
  requestView,
  storyView,
  tradeView,
} from './village';

export * from './hamlet';
export * from './village';
import { balancesView, businessesView, demandView } from './zones';
import { eveningView, footfallView, gapsView, placesView, streetViews } from './evenings';
import { agreementViews } from './agreements';
import { districtViews } from './districts';
import { eraView } from './era';
import { meetingView } from './meeting';
import { duetsView, handView, riddleView, tableView, walkView, wildsView } from './table';
import { tourismView } from './tourism';
import { watchedView } from '../systems/threats/watched';
import { turnOutView } from '../systems/projects/turnout';
import { shelterView } from './bank';
import { marksView } from './marks';

export function clockView(state: WorldState): ClockView {
  const view: ClockView = { tick: state.tick, speed: effectiveSpeed(state), ...calendar(state.tick) };
  // Dusk at half speed, for the top bar.
  if (isLingeringDusk(state)) view.lingering = true;
  return view;
}

export function buildingView(b: Building): BuildingView {
  const view: BuildingView = {
    id: b.id,
    def: b.def,
    x: b.x,
    z: b.z,
    rot: b.rot,
    builtBy: b.builtBy,
    handmade: b.handmade,
    stage: b.stage,
    foundation: b.foundation,
  };
  if (b.custom) view.custom = { ...b.custom };
  if (b.lot) view.lot = b.lot;
  if (b.style) view.style = b.style;
  if (b.rt?.modules?.length) view.modules = b.rt.modules.map(([s, m]) => [s, m]);
  if (b.rt) view.rt = runtimeView(b.def, b.rt, b);
  if (b.cafe) view.cafe = true;
  if (b.trade) view.trade = b.trade;
  if (b.level && b.level > 1) view.level = b.level;
  if (b.keeperId) view.keeperId = b.keeperId;
  if (b.storeys !== undefined) view.storeys = b.storeys;
  // A master works here: the sign over the door (R3B keeps Building.masterId).
  if (b.masterId) view.master = true;
  // The era it was built in (absent while the Old Age) and a works' smoke (V5A, V5B).
  if (b.era) view.era = b.era;
  if (b.smoke) view.smoke = b.smoke;
  return view;
}

export function decorView(d: Decor): DecorView {
  return { id: d.id, def: d.def, fx: d.fx, fz: d.fz, rot: d.rot, builtBy: d.builtBy };
}

export function noteView(n: Note): NoteView {
  return { id: n.id, x: n.x, z: n.z, text: n.text, by: n.by, tick: n.tick };
}

export function seatView(state: WorldState, seat: SeatId): SeatView {
  const s = state.seats.find((x) => x.seat === seat);
  return {
    seat,
    name: s?.name ?? `Player ${seat + 1}`,
    color: s?.color ?? 0x888888,
    lens: s?.lens ?? 'hearth',
    connected: state.time.connected.includes(seat),
    desiredSpeed: state.time.desired[seat] ?? DEFAULT_SPEED,
    lastSeenTick: s?.lastSeenTick ?? 0,
  };
}

/** Everything the client needs to build its Mirror. Layers are copies. */
export function buildView(state: WorldState): ViewSnapshot {
  const layers = {} as Record<LayerName, Uint8Array | Int32Array>;
  for (const name of LAYER_NAMES) layers[name] = state.map[name].slice();
  return {
    simVersion: SIM_VERSION,
    saveVersion: state.saveVersion,
    size: MAP_SIZE,
    lastTurn: state.lastTurn,
    layers,
    buildings: state.buildings.map(buildingView),
    decor: state.decor.map(decorView),
    notes: state.notes.map(noteView),
    seats: state.seats.map((s) => seatView(state, s.seat)),
    settings: { ...state.settings },
    clock: clockView(state),
    meta: {
      startArea: [...state.meta.startArea],
      valleyGate: [...state.meta.valleyGate],
      flow: state.meta.flow,
    },
    residents: state.residents.map((r) => residentView(state, r)),
    households: state.households.map(householdView),
    stocks: stocksView(state),
    budget: budgetView(state),
    wishes: state.wishes.map((w) => wishView(state, w)),
    patterns: content.patterns.map((p) => patternView(state, p.id)),
    chronicle: state.chronicle.map(chronicleView),
    achievements: content.achievements.map((a) => achievementView(state, a.id)),
    town: townView(state),
    market: marketView(state),
    levers: leversView(state),
    loans: loansView(state),
    lots: state.lots.map((l) => lotView(l, state)),
    trade: tradeView(state),
    charter: charterView(state),
    innovations: state.innovations.map((i) => innovationView(state, i.id)),
    plans: state.plans.map(planView),
    requests: state.requests.map((r) => requestView(state, r)),
    stories: state.stories.map((s) => storyView(state, s)),
    seasonCard: seasonCardView(state),
    weather: weatherView(state),
    festival: festivalView(state),
    festivalResult: festivalResultView(state),
    renown: renownView(state),
    commissions: state.commissions.list.map(commissionView),
    dock: dockView(state),
    fieldGuide: state.nature.guide.map(fieldGuideEntryView),
    fieldGuideHints: fieldGuideHintsView(state),
    habitats: [...state.nature.habitats],
    threat: threatView(state),
    watch: watchView(state),
    raid: raidView(state),
    trial: trialView(state),
    guide: guideView(state),
    demand: demandView(state),
    balances: balancesView(state),
    businesses: businessesView(state),
    places: placesView(state),
    gaps: gapsView(state),
    evening: eveningView(state),
    streets: streetViews(state),
    footfall: footfallView(state),
    watched: watchedView(state),
    turnOut: turnOutView(state),
    shelter: shelterView(state),
    marks: marksView(state),
    supplies: suppliesView(state),
    townBook: townBookView(state),
    project: projectView(state),
    projectsDone: projectsDoneView(state),
    show: showView(state),
    gatherings: gatheringsView(state),
    era: eraView(state),
    districts: districtViews(state),
    agreements: agreementViews(state),
    tourism: tourismView(state),
    table: tableView(state),
    walk: walkView(state),
    riddle: riddleView(state),
    meeting: meetingView(state),
    hand: handView(state),
    wilds: wildsView(state),
    duets: duetsView(state),
  };
}
