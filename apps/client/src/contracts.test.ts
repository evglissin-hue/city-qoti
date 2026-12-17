// Type-level check that every I0 contract exists and is exported with its specified shape
// (docs/spec/20-architecture.md and 21-networking-and-saves.md). `npm run typecheck` fails if
// a contract is renamed or loses a member; additive changes keep it green.
import type { BuildingDef, Content, Cost, DecorDef, PlacementRule, RoadDef, TreeDef } from '@qoti/content';
import type { C2S, PresenceMsg, PresenceUpdate, RosterEntry, S2C, ValleyMeta } from '@qoti/protocol';
import type {
  BuildingView,
  ClockView,
  Command,
  CommandHandler,
  DecorView,
  EntityId,
  LayerName,
  LayerPatch,
  Lens,
  MapReader,
  NoteView,
  Rect,
  RejectReason,
  RoadKind,
  Rot4,
  SeatedCommand,
  SeatId,
  SeatView,
  SimEvent,
  Speed,
  System,
  TickCtx,
  TreeSpecies,
  Turn,
  ValleySettings,
  ViewSnapshot,
  WorldState,
} from '@qoti/sim';
import { describe, expectTypeOf, it } from 'vitest';
import type { PointerInfo, Tool } from './input/tool';
import type { RoomConnection } from './net/connection';
import type { Ghost, RenderApi } from './render/api';
import type { FromWorker, ToWorker } from './worker/messages';

describe('I0 contracts', () => {
  it('ids and settings', () => {
    expectTypeOf<SeatId>().toEqualTypeOf<0 | 1 | 2 | 3>();
    expectTypeOf<EntityId>().toEqualTypeOf<number>();
    expectTypeOf<Rot4>().toEqualTypeOf<0 | 1 | 2 | 3>();
    expectTypeOf<Speed>().toEqualTypeOf<0 | 1 | 2 | 3>();
    expectTypeOf<Lens>().toEqualTypeOf<'hearth' | 'ledger'>();
    expectTypeOf<RoadKind>().toEqualTypeOf<'path' | 'lane' | 'street'>();
    // P9G added four (additive).
    expectTypeOf<TreeSpecies>().toEqualTypeOf<
      'oak' | 'birch' | 'pine' | 'willow' | 'maple' | 'poplar' | 'rowan'
    >();
    expectTypeOf<Rect>().toEqualTypeOf<[x0: number, z0: number, x1: number, z1: number]>();
    expectTypeOf<LayerName>().toEqualTypeOf<
      | 'height'
      | 'terrain'
      | 'water'
      | 'fertility'
      | 'deposit'
      | 'road'
      | 'tree'
      | 'occupant'
      | 'zone'
      | 'parcel'
      | 'flags'
      | 'charm'
      | 'charmNature'
      | 'charmComfort'
      | 'charmLight'
      | 'charmView'
      | 'charmNoise'
      | 'fieldOwner'
      | 'crop'
      | 'lot'
      | 'traffic'
      | 'wear'
    >();
    expectTypeOf<keyof ValleySettings>().toEqualTypeOf<
      | 'mode'
      | 'economy'
      | 'threat'
      | 'togetherOnly'
      | 'townName'
      | 'valleyName'
      | 'guide'
      // R2 (R2.0)
      | 'eveningLingers'
      // P12 (P12.0)
      | 'lean'
    >();
  });

  it('commands, turns and reject reasons', () => {
    expectTypeOf<Command['t']>().toEqualTypeOf<
      | 'road.paint'
      | 'road.remove'
      | 'build.place'
      | 'build.remove'
      | 'decor.place'
      | 'decor.placeRun'
      | 'decor.remove'
      | 'tree.plant'
      | 'tree.remove'
      | 'note.pin'
      | 'note.remove'
      | 'time.setSpeed'
      | 'seat.setProfile'
      | 'valley.setSettings'
      | 'sys.seatJoined'
      | 'sys.seatLeft'
      | 'build.customize'
      | 'build.setPriority'
      | 'build.setPaused'
      | 'field.paint'
      | 'field.remove'
      | 'zone.paint'
      | 'zone.clear'
      | 'ledger.setWageLevel'
      | 'ledger.setTaxRate'
      | 'ledger.setPriceCap'
      | 'loan.take'
      | 'loan.repay'
      | 'plan.add'
      | 'plan.remove'
      | 'plan.approve'
      | 'plan.comment'
      | 'plan.seen'
      | 'plan.edit'
      | 'request.add'
      | 'request.resolve'
      | 'charter.claim'
      | 'terrain.raise'
      | 'terrain.lower'
      | 'build.pinRecipe'
      // I3 (C5.0)
      | 'festival.plan'
      | 'festival.keepPiece'
      | 'commission.accept'
      | 'commission.decline'
      | 'ledger.setMarketDay'
      | 'ledger.setQuietHours'
      | 'terrain.pond'
      | 'terrain.fill'
      // P9 (P9I)
      | 'gathering.host'
      | 'build.setModule'
      | 'wall.paint'
      | 'wall.remove'
      | 'gate.set'
      | 'watch.setTarget'
      | 'watch.setBudget'
      | 'watch.setPosture'
      | 'watch.ringBell'
      | 'watch.lightLanterns'
      | 'bandit.decide'
      | 'guide.setHidden'
      // R1 (R1.0)
      | 'carrier.setRule'
      | 'carrier.setReserve'
      | 'carrier.setBudget'
      | 'season.setPlan'
      | 'decor.move'
      | 'build.move'
      // R2 (R2.0)
      | 'road.setEvening'
      | 'road.rename'
      | 'place.rename'
      // R3 (R3.0)
      | 'place.setPriority'
      // P7 (P7.0)
      | 'project.start'
      | 'project.workDay'
      | 'project.cancel'
      // P12 (P12D)
      | 'turnOut.call'
      // P12 (P12I)
      | 'carrier.setFirst'
    >();
    expectTypeOf<SeatedCommand>().toEqualTypeOf<{ seat: SeatId; seq: number; cmd: Command }>();
    expectTypeOf<Turn>().toEqualTypeOf<{ t: number; cmds: SeatedCommand[] }>();
    expectTypeOf<RejectReason>().toEqualTypeOf<
      | 'OUT_OF_BOUNDS'
      | 'LOCKED_PARCEL'
      | 'WATER'
      | 'OCCUPIED'
      | 'TOO_STEEP'
      | 'NEEDS_DEPOSIT'
      | 'NEEDS_WATER_EDGE'
      | 'NEEDS_FERTILITY'
      | 'CANNOT_AFFORD'
      | 'NOT_FOUND'
      | 'NOT_ALLOWED'
      | 'TOGETHER_ONLY'
      | 'TOO_MANY'
      | 'INVALID'
      | 'LEAN_TIMES'
      | 'LOCKED'
      | 'OUT_OF_RANGE'
      | 'CHANGED'
      | 'CREDIT_LIMIT'
      | 'NOT_READY'
      | 'WOULD_ENCLOSE'
      | 'FROZEN'
      | 'NO_RAID'
      // Playtest round three
      | 'CUT_OFF'
      // P1 (playtest)
      | 'HALL_STAYS'
      | 'TOO_LATE'
      // R1 (R1.0)
      | 'NEEDS_WOODS'
      | 'NEEDS_RIVER'
      | 'NEEDS_OPEN_GROUND'
      | 'NEEDS_ROAD'
      | 'NEEDS_VALLEY_ROAD'
      // P9 (P9I)
      | 'ALREADY_SET'
      | 'HELD_TODAY'
      | 'TOO_COLD'
      | 'LARDER_SHORT'
      // P12 (P12D)
      | 'SEASON_SPENT'
      | 'NOTHING_TO_SPARE'
    >();
  });

  it('views and events', () => {
    expectTypeOf<keyof ViewSnapshot>().toEqualTypeOf<
      | 'simVersion'
      | 'saveVersion'
      | 'size'
      | 'lastTurn'
      | 'layers'
      | 'buildings'
      | 'decor'
      | 'notes'
      | 'seats'
      | 'settings'
      | 'clock'
      | 'meta'
      | 'residents'
      | 'households'
      | 'stocks'
      | 'budget'
      | 'wishes'
      | 'patterns'
      | 'chronicle'
      | 'achievements'
      | 'town'
      | 'market'
      | 'levers'
      | 'loans'
      | 'lots'
      | 'trade'
      | 'charter'
      | 'innovations'
      | 'plans'
      | 'requests'
      | 'stories'
      // I3 (C5.0)
      | 'seasonCard'
      | 'weather'
      | 'festival'
      | 'festivalResult'
      | 'renown'
      | 'commissions'
      | 'dock'
      | 'fieldGuide'
      // C5C (additive)
      | 'fieldGuideHints'
      | 'habitats'
      | 'threat'
      | 'watch'
      | 'raid'
      | 'trial'
      | 'guide'
      // R1 (R1.0)
      | 'demand'
      | 'balances'
      | 'businesses'
      // R2 (R2.0)
      | 'places'
      | 'gaps'
      | 'evening'
      | 'streets'
      | 'footfall'
      // R3 (R3.0)
      | 'supplies'
      | 'townBook'
      // P7 (P7.0)
      | 'project'
      | 'projectsDone'
      | 'show'
      // P9 (P9I)
      | 'gatherings'
      // P12 (P12.0)
      | 'watched'
      // P12 (P12D)
      | 'turnOut'
      // P12 (P12F)
      | 'shelter'
      // P12 (P12E)
      | 'marks'
    >();
    expectTypeOf<ViewSnapshot['meta']>().toEqualTypeOf<WorldState['meta']>();
    expectTypeOf<keyof ClockView>().toEqualTypeOf<
      'tick' | 'speed' | 'year' | 'season' | 'day' | 'hour' | 'minute' | 'lingering'
    >();
    expectTypeOf<keyof SeatView>().toEqualTypeOf<
      'seat' | 'name' | 'color' | 'lens' | 'connected' | 'desiredSpeed' | 'lastSeenTick'
    >();
    expectTypeOf<keyof DecorView>().toEqualTypeOf<'id' | 'def' | 'fx' | 'fz' | 'rot' | 'builtBy'>();
    expectTypeOf<keyof NoteView>().toEqualTypeOf<'id' | 'x' | 'z' | 'text' | 'by' | 'tick'>();
    expectTypeOf<BuildingView['stage']>().toEqualTypeOf<'construction' | 'built'>();
    expectTypeOf<SimEvent['e']>().toEqualTypeOf<
      | 'tiles.changed'
      | 'building.added'
      | 'building.updated'
      | 'building.removed'
      | 'decor.added'
      | 'decor.removed'
      | 'note.added'
      | 'note.removed'
      | 'seat.updated'
      | 'settings.updated'
      | 'clock'
      | 'command.rejected'
      | 'notify'
      | 'resident.added'
      | 'resident.updated'
      | 'resident.removed'
      | 'household.added'
      | 'household.updated'
      | 'household.removed'
      | 'stocks.updated'
      | 'budget.updated'
      | 'town.updated'
      | 'wish.added'
      | 'wish.granted'
      | 'wish.expired'
      | 'pattern.discovered'
      | 'pattern.siteAdded'
      | 'pattern.siteRemoved'
      | 'pattern.updated'
      | 'chronicle.added'
      | 'achievement.unlocked'
      | 'market.updated'
      | 'levers.updated'
      | 'loans.updated'
      | 'trade.updated'
      | 'lot.added'
      | 'lot.updated'
      | 'lot.removed'
      | 'charter.updated'
      | 'rank.up'
      | 'innovation.updated'
      | 'innovation.unlocked'
      | 'plan.added'
      | 'plan.updated'
      | 'plan.removed'
      | 'request.added'
      | 'request.updated'
      | 'story.step'
      | 'life.event'
      // I3 (C5.0)
      | 'season.started'
      | 'season.report'
      | 'weather.updated'
      | 'event.forecast'
      | 'event.started'
      | 'event.ended'
      | 'festival.updated'
      | 'festival.started'
      | 'festival.ended'
      | 'together.moment'
      | 'renown.updated'
      | 'commission.added'
      | 'commission.updated'
      | 'commission.removed'
      | 'dock.updated'
      | 'species.sighted'
      | 'habitats.updated'
      | 'threat.updated'
      | 'watch.updated'
      | 'raid.started'
      | 'raid.updated'
      | 'raid.ended'
      | 'bandit.captured'
      | 'trial.updated'
      | 'guide.step'
      // R1 (R1.0)
      | 'demand.updated'
      | 'balances.updated'
      | 'business.updated'
      // R2 (R2.0)
      | 'places.updated'
      | 'evening.closed'
      | 'gaps.updated'
      | 'streets.updated'
      | 'footfall.updated'
      // R3 (R3.0)
      | 'supplies.updated'
      | 'townBook.updated'
      // P7 (P7.0)
      | 'project.updated'
      | 'project.done'
      | 'show.judged'
      // P7 (P7H)
      | 'story.updated'
      // P9 (P9I)
      | 'gathering.updated'
      // P12 (P12.0)
      | 'watched.updated'
      // P12 (P12D)
      | 'turnOut.updated'
      // P12 (P12F)
      | 'shelter.updated'
      // P12 (P12E)
      | 'marks.updated'
    >();
    expectTypeOf<keyof LayerPatch>().toEqualTypeOf<'layer' | 'rect' | 'data'>();
  });

  it('sim interfaces', () => {
    expectTypeOf<keyof MapReader>().toEqualTypeOf<
      | 'size'
      | 'height'
      | 'terrain'
      | 'water'
      | 'road'
      | 'tree'
      | 'occupant'
      | 'deposit'
      | 'fertility'
      | 'parcelUnlocked'
      | 'decorNear'
      // R1B: the valley road's gate and the roads' version (optional; caches key on it)
      | 'valleyGate'
      | 'roadVersion'
      | 'occupantDef'
    >();
    expectTypeOf<keyof CommandHandler>().toEqualTypeOf<'type' | 'validate' | 'apply'>();
    expectTypeOf<keyof System>().toEqualTypeOf<'id' | 'order' | 'every' | 'offset' | 'tick'>();
    expectTypeOf<keyof TickCtx>().toEqualTypeOf<'events' | 'rng' | 'content' | 'dirty'>();
  });

  it('client interfaces', () => {
    expectTypeOf<keyof RenderApi>().toEqualTypeOf<
      | 'pickTile'
      | 'pickEntity'
      | 'setGhost'
      | 'setOverlay'
      // P2-D (additive): the waiting markers over sites, on in the Ledger
      | 'setSiteMarkers'
      | 'setPresence'
      | 'ping'
      | 'focus'
      | 'setQuality'
      | 'project'
      | 'presenceAt'
      | 'follow'
      | 'setBubbles'
      | 'highlight'
      // R3G (additive): the endpaper map as a still for the printed storybook
      | 'endpaperStill'
      // P8D (additive): the sign under a pointer, and the buildings of its group
      | 'pickSign'
    >();
    expectTypeOf<Ghost['kind']>().toExtend<string>();
    expectTypeOf<ToWorker['k']>().toEqualTypeOf<
      'init' | 'turns' | 'snapshot' | 'hash' | 'inspect' | 'thread' | 'debugCorrupt' | 'debugThreads'
    >();
    expectTypeOf<FromWorker['k']>().toEqualTypeOf<
      'ready' | 'update' | 'agents' | 'hash' | 'snapshot' | 'error' | 'inspected' | 'threaded'
    >();
    expectTypeOf<RoomConnection>().toHaveProperty('submit');
    expectTypeOf<RoomConnection>().toHaveProperty('status');
    expectTypeOf<Tool['lane']>().toEqualTypeOf<'hearth' | 'ledger' | 'shared'>();
    expectTypeOf<PointerInfo>().toHaveProperty('tile');
  });

  it('protocol messages', () => {
    expectTypeOf<C2S['k']>().toEqualTypeOf<
      'hello' | 'cmd' | 'presence' | 'ping' | 'emote' | 'hash' | 'snapshot' | 'bye'
    >();
    expectTypeOf<S2C['k']>().toEqualTypeOf<
      | 'welcome'
      | 'turn'
      | 'presence'
      | 'ping'
      | 'emote'
      | 'roster'
      | 'needSnapshot'
      | 'resync'
      | 'reloadRequired'
      | 'error'
    >();
    expectTypeOf<keyof ValleyMeta>().toEqualTypeOf<'id' | 'seed' | 'settings' | 'createdAt'>();
    expectTypeOf<RosterEntry>().toEqualTypeOf<{ seat: SeatId; connected: boolean }>();
    expectTypeOf<PresenceMsg['k']>().toEqualTypeOf<'presence' | 'ping' | 'emote' | 'roster'>();
    expectTypeOf<keyof PresenceUpdate>().toEqualTypeOf<'cursor' | 'tool' | 'cam'>();
  });

  it('content types', () => {
    expectTypeOf<BuildingDef['category']>().toEqualTypeOf<
      'home' | 'production' | 'storage' | 'service' | 'civic' | 'landmark' | 'defense'
    >();
    expectTypeOf<DecorDef>().toHaveProperty('radius');
    expectTypeOf<RoadDef>().toHaveProperty('layerValue');
    expectTypeOf<TreeDef>().toHaveProperty('species');
    expectTypeOf<Cost>().toHaveProperty('coins');
    expectTypeOf<PlacementRule['kind']>().toEqualTypeOf<
      // R1 (R1.0): the site rules of specialized buildings
      | 'waterEdge'
      | 'deposit'
      | 'fertility'
      | 'height'
      | 'woods'
      | 'river'
      | 'openGround'
      | 'road'
      | 'valleyRoad'
    >();
    expectTypeOf<Content>().toHaveProperty('buildingById');
  });
});
