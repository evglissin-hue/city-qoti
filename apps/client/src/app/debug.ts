import { content } from '@qoti/content';
import {
  base64ToBytes,
  canPaintRoad,
  canPlaceBuilding,
  canPlaceDecor,
  AGENT_STRIDE,
  entranceTiles,
  facing,
  footprintSize,
  MAP_SIZE,
  TILE_FP,
  type Command,
  type Lens,
  type LayerName,
  type RankId,
  type Rot4,
  type Turn,
  type ValleySettings,
} from '@qoti/sim';
import type { Selection } from '../input/context';
import type { CameraView } from '../input/camera';
import { reportStore } from '../net/reports';
import { layOut } from '../input/layoutPick';
import { applySettings, loadSettings } from '../ui/settings';
import { decorShowcase, type ShowcaseFolk, type ShowcasePiece } from '../render/decorShowcase';
import { folkShowcase } from '../render/folkShowcase';
import { fitShowcase } from '../render/fitShowcase';
import { streetsShowcase } from '../render/streetsShowcase';
import { roadsShowcase } from '../render/roadShowcase';
import { audio, type SoundCueId } from '../audio/api';
import { audioEngine } from '../audio/install';
import { ringChime } from '../audio/bells';
import { LEVEL_ROWS, villageShowcase } from '../render/showcase';
import { doingsState, setDoingsHour, type GameKind } from '../render/doingPoses';
import { setLeisureForce, sitesOf, TRADE_ORDER, type LeisureKind } from '../render/leisure';
import {
  leisureArriveAll,
  leisureArrived,
  leisureState,
  resetLeisurePoses,
  stagedLeisureDoing,
} from '../render/leisurePoses';
import { FIELD_ORDER } from '../render/fieldWork';
import { doingsShowcase, sittersShowcase } from '../render/doingsShowcase';
import { gatheringSeats, SEAT_REACH } from '../render/gatherings';
import { gatherBlocked } from '../state/gatherCheck';
import { setFestivalForce } from '../render/festivalDance';
import {
  forceMoment,
  momentPeople,
  momentsAt,
  momentSpot,
  type MomentKind,
  type MomentReads,
} from '../render/moments';
import { musicPlanOf } from '../render/musicianPoses';
import { bandPlanOf } from '../render/bandstandPoses';
import { buskersAt, carolAt, musicTick, setMusiciansHour } from '../render/musicians';
import { seasonsShowcase } from '../render/seasonsShowcase';
import { townShowcase, type TownShowcaseOptions } from '../render/townShowcase';
import { fakeCharm, fakeRuntime, startSyntheticResidents, type SyntheticOptions } from '../render/synthetic';
import { SimHost } from '../worker/host';
import { overlayMocks, overlayVillageMocks } from './fixture';
import { forceProclamation, gatheringSpot, proclamationAt } from '../render/proclamation';
import type { GroundAo } from '../render/groundAo';
import { startLampSequence, type LampSequence, type LampSequenceOptions } from '../render/lampSequence';
import { layerTriangles, runPerf, type PerfOptions } from './perf';
import type { Session } from './session';
import { lamplitHour, lampOverride } from '../ui/cards';
import { pinnedSkyHour } from '../ui/topbar/Clock';
import { SKY_MOON, SKY_MOON_LOOK } from '../render/moon';
import { birdsShown, birdsSkip, birdsSpots, starForce } from '../render/layers/birds';
import { windToysShown } from '../render/layers/windToys';

/** The UiState signal behind each post card, for `setUi`. */
const CARD_SIGNAL: Record<string, string> = {
  away: 'letter',
  chapter: 'chapter',
  edition: 'edition',
  'festival-result': 'festivalCard',
  'season-card': 'almanac',
  'story-letter': 'storyLetter',
  'whats-new': 'whatsNew',
};
import { groundTiles, topGroundLayer } from '../ui/groundHighlight';

export interface GoldenScript {
  seed: string;
  settings: ValleySettings;
  lastTurn: number;
  turns: Turn[];
}

import { DEBUG } from './debugFlag';
import { QUALITY_PRESETS } from '../render/quality';
import { wildlifePlanned, wildlifeShown, wildlifeSkip, wildlifeSpots } from '../render/layers/wildlife';
export { DEBUG };

/** Tiles around the start area center, nearest first, that are on screen. */
function nearbyTiles(session: Session, radius: number): [number, number][] {
  const [x0, z0, x1, z1] = session.mirror.meta.startArea;
  const cx = Math.floor((x0 + x1) / 2);
  const cz = Math.floor((z0 + z1) / 2);
  const out: [number, number][] = [];
  for (let r = 0; r <= radius; r++) {
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        if (session.renderer?.screenOf(cx + dx, cz + dz)) out.push([cx + dx, cz + dz]);
      }
    }
  }
  return out;
}

/**
 * window.__qoti, only with ?debug: mirror counts, last turn and last hash for tests, plus helpers
 * that find valid, visible spots so end to end tests can drive the real tools with the mouse.
 */
export function installDebugHook(getSession: () => Session | null): void {
  if (!DEBUG) return;
  const s = () => getSession();
  let stopSynth: (() => void) | null = null;
  let lamps: LampSequence | null = null;
  const hook = {
    status: () => s()?.connection?.status.value ?? 'none',
    phase: () => s()?.phase.value ?? 'none',
    seat: () => s()?.seat ?? null,
    valleyId: () => s()?.target.valleyId ?? null,
    counts: () => {
      const m = s()?.mirror;
      if (!m) return null;
      return {
        buildings: m.buildings.size,
        decor: m.decor.size,
        notes: m.notes.size,
        trees: m.treeCount(),
        roads: m.roadCount(),
      };
    },
    lastTurn: () => s()?.mirror.lastTurn.value ?? 0,
    /** [x, z] in tiles of every decor piece of a def (for framing a look at the orchard trees). */
    decorOf: (def: string) =>
      [...(s()?.mirror.decor.values() ?? [])]
        .filter((d) => d.def === def)
        .map((d) => [d.fx / TILE_FP, d.fz / TILE_FP] as [number, number]),
    /** [id, x, z] of the agents in the latest frame carrying an AgentFlags bit (raiders 256). */
    agentsWith: (flag: number) => {
      const L = s()?.mirror.agents.latest;
      const out: [number, number, number][] = [];
      if (!L) return out;
      for (let o = 0; o + AGENT_STRIDE <= L.length; o += AGENT_STRIDE)
        if (L[o + 7]! & flag) out.push([L[o]!, L[o + 1]!, L[o + 2]!]);
      return out;
    },
    clock: () => {
      const m = s()?.mirror;
      return m ? { ...m.clock.value, tick: m.tick.value } : null;
    },
    lastHash: () => s()?.debug.lastHash ?? null,
    hashAt: (t: number) => s()?.debug.hashes.get(t) ?? null,
    hashTurns: () => [...(s()?.debug.hashes.keys() ?? [])],
    firstSeen: (key: string) => s()?.debug.firstSeen.get(key) ?? null,
    /** Earliest time an entity of `kind` ('building', 'decor', 'note') first appeared at or after `since`. */
    seenSince: (kind: string, since: number) => {
      let best: number | null = null;
      for (const [key, at] of s()?.debug.firstSeen ?? []) {
        if (key.startsWith(`${kind}:`) && at >= since && (best === null || at < best)) best = at;
      }
      return best;
    },
    lastSubmitAt: () => s()?.debug.lastSubmitAt ?? 0,
    resyncs: () => s()?.debug.resyncs ?? 0,
    /** Makes this seat's sim drift from the room's; the room should notice and resync it. */
    corrupt: () => s()?.corruptForTest(),
    stats: () => s()?.renderer?.stats ?? null,
    screenOf: (x: number, z: number) => s()?.renderer?.screenOf(x, z) ?? null,
    screenOfFp: (fx: number, fz: number) => s()?.renderer?.screenOfFp(fx, fz) ?? null,
    selectTool: (id: string, variant?: string) => s()?.tools?.select(id, variant),
    submit: (cmd: Command) => s()?.submit(cmd) ?? -1,
    /**
     * Where to hover so the building tool places `def` validly; returns the hover tile too.
     * With `uncovered`, only a tile whose screen point is on the canvas itself counts: one under
     * the build picker or a card never hears the pointer, so its ghost and hint would not move.
     */
    findBuildingSpot: (def: string, rot: Rot4 = 0, uncovered = false) => {
      const session = s();
      const d = content.buildingById.get(def);
      if (!session || !d) return null;
      const [w, h] = footprintSize(d, rot);
      for (const [tx, tz] of nearbyTiles(session, 20)) {
        if (uncovered) {
          const p = session.renderer?.screenOf(tx, tz);
          if (!p || document.elementFromPoint(p.x, p.y)?.tagName !== 'CANVAS') continue;
        }
        const x = tx - Math.floor((w - 1) / 2);
        const z = tz - Math.floor((h - 1) / 2);
        // Keep one free tile around it, so a pixel of picking error cannot spoil the click.
        const ok =
          canPlaceBuilding(session.mirror, d, x, z, rot).ok &&
          canPlaceBuilding(session.mirror, d, x - 1, z - 1, rot).ok &&
          canPlaceBuilding(session.mirror, d, x + 1, z + 1, rot).ok;
        if (ok) return { x, z, tile: [tx, tz] as [number, number] };
      }
      return null;
    },
    /**
     * An n-by-n box of open ground (no building, water or tree, as festival.plan wants) with a
     * free tile round it, on screen clear of the left-hand book and the bars, for dragging a site.
     */
    findOpenGround: (n = 7) => {
      const session = s();
      const r = session?.renderer;
      if (!session || !r) return null;
      const m = session.mirror;
      const free = (x: number, z: number) => !m.occupant(x, z) && !m.water(x, z) && !m.tree(x, z);
      const clear = (x: number, z: number) => {
        const p = r.screenOf(x, z);
        return (
          !!p && p.x > 440 && p.x < window.innerWidth - 200 && p.y > 120 && p.y < window.innerHeight - 220
        );
      };
      for (const [x0, z0] of nearbyTiles(session, 20)) {
        let ok = clear(x0, z0) && clear(x0 + n - 1, z0 + n - 1);
        for (let z = z0 - 1; ok && z <= z0 + n; z++)
          for (let x = x0 - 1; ok && x <= x0 + n; x++) ok = free(x, z);
        if (ok)
          return { from: [x0, z0] as [number, number], to: [x0 + n - 1, z0 + n - 1] as [number, number] };
      }
      return null;
    },
    /** A spot for `def` with its door on a road (any turn), for the guide's lane step. */
    findRoadSpot: (def: string) => {
      const session = s();
      const d = content.buildingById.get(def);
      if (!session || !d) return null;
      for (const [x, z] of nearbyTiles(session, 20)) {
        for (const rot of [0, 1, 2, 3] as Rot4[]) {
          const check = canPlaceBuilding(session.mirror, d, x, z, rot);
          if (check.ok && !check.warnings?.includes('NO_ROAD')) return { x, z, rot };
        }
      }
      return null;
    },
    /** The first days guide as this seat's mirror has it. */
    guide: () => s()?.mirror.guide.value ?? null,
    /** The center of a tile where `def` fits with room to spare. */
    findDecorSpot: (def: string) => {
      const session = s();
      const d = content.decorById.get(def);
      if (!session || !d) return null;
      for (const [tx, tz] of nearbyTiles(session, 20)) {
        const fx = tx * TILE_FP + TILE_FP / 2;
        const fz = tz * TILE_FP + TILE_FP / 2;
        const ok = [
          [0, 0],
          [-60, -60],
          [60, 60],
          [-60, 60],
          [60, -60],
        ].every(([ox, oz]) => canPlaceDecor(session.mirror, d, fx + ox!, fz + oz!, 0).ok);
        if (ok) return { fx, fz, tile: [tx, tz] as [number, number] };
      }
      return null;
    },
    /** A straight east-west run of `len` paintable tiles, all on screen. */
    findRoadRun: (len: number) => {
      const session = s();
      if (!session) return null;
      for (const [tx, tz] of nearbyTiles(session, 18)) {
        const tiles: [number, number][] = [];
        for (let i = 0; i < len; i++) tiles.push([tx + i, tz]);
        const visible = tiles.every(([x, z]) => session.renderer?.screenOf(x, z));
        const clear = tiles.every(([x, z]) => !session.mirror.road(x, z) && !session.mirror.tree(x, z));
        if (visible && clear && canPaintRoad(session.mirror, 'path', tiles).ok) return tiles;
      }
      return null;
    },
    /** Runs a golden script in a fresh sim worker and resolves with the final state hash. */
    runGolden: async (script: GoldenScript) => {
      const host = new SimHost();
      try {
        const turns = [...script.turns];
        if ((turns[turns.length - 1]?.t ?? 0) < script.lastTurn) turns.push({ t: script.lastTurn, cmds: [] });
        await host.init({ kind: 'new', seed: script.seed, settings: script.settings }, turns);
        return (await host.hash()).h;
      } finally {
        host.terminate();
      }
    },
    /** Replays a snapshot (base64) to turn `to` in a fresh sim worker; resolves with the hash. */
    runSnapshot: async (data: string, to: number) => {
      const host = new SimHost();
      try {
        await host.init({ kind: 'snapshot', data: base64ToBytes(data) }, [{ t: to, cmds: [] }]);
        return (await host.hash()).h;
      } finally {
        host.terminate();
      }
    },
    /** Glides the camera to the start area at `distance`, for screenshots. */
    focusStart: (distance = 18, snap = false) => {
      const session = s();
      if (!session) return;
      const [x0, z0, x1, z1] = session.mirror.meta.startArea;
      session.renderer?.focus((x0 + x1) / 2, (z0 + z1) / 2, distance);
      // Snap skips the glide, which crawls at SwiftShader frame rates.
      if (snap) session.renderer?.rig.snap();
    },
    /** Holds a pattern's layout on the Lay it out tool, as the Pattern Book's button does. */
    layOut: (pattern: string) => {
      layOut(pattern);
      s()?.tools?.select('layout');
    },
    /** Points the camera at a tile (snapped: SwiftShader glides slowly). */
    focusTile: (x: number, z: number, distance = 14) => {
      const session = s();
      session?.renderer?.focus(x + 0.5, z + 0.5, distance);
      session?.renderer?.rig.snap();
    },
    /**
     * The camera's view, or with one given (a note's `camera`, `npm run notes`), stands there,
     * so a build session sees what the player saw.
     */
    view: (v?: CameraView) => {
      const rig = s()?.renderer?.rig;
      if (!rig) return null;
      if (v) rig.restoreView(v);
      return rig.saveView();
    },
    /** This valley's crash reports, notes and frame times (solo: kept on this device). */
    reports: async () => {
      const session = s();
      return session ? reportStore(session.target).list() : null;
    },
    /** The frame-time sampler (app/frameSampler.ts): samples sent, and a send of what is counted. */
    frames: {
      sent: () => s()?.frameSampler?.sent ?? 0,
      flush: () => s()?.frameSampler?.flush(),
    },
    /** Pins the lighting to an hour of the day (null follows the clock again). */
    setHour: (hour: number | null) => {
      s()?.renderer?.setDebugHour(hour);
      // The doings by the hour follow it too (looks only; who the sim has out does not).
      setDoingsHour(hour);
      // And the musicians' plan (who is out at that hour; looks and their sound spots).
      setMusiciansHour(hour);
      // The paper follows the debug hour too, so shots by lamplight match the light.
      lampOverride.value = hour === null ? null : lamplitHour(hour);
      pinnedSkyHour.value = hour;
    },
    /** The session's UI signals (cards, panels), for e2e. */
    ui: () => s()?.ui ?? null,
    /** Opens this season's almanac card, as a new season would; false when there is none yet. */
    showSeasonCard: () => {
      const session = s();
      const view = session?.mirror.seasonCard.value;
      if (!session || !view) return false;
      session.ui.almanac.value = { kind: 'card', view };
      return true;
    },
    /** Shows the last evening edition as the card (the &evening mocks fill it); false when there is none. */
    edition: () => {
      const session = s();
      const v = session?.mirror.evening.value;
      if (!session || !v) return false;
      session.ui.edition.value = v;
      return true;
    },
    // Hamlet UI helpers for tests and screenshots.
    mode: () => s()?.mirror.settings.value.mode ?? null,
    /** The Mirror itself, for the storybook's e2e (its Chronicle, and a Town Book laid in). */
    mirror: () => s()?.mirror ?? null,
    town: () => s()?.mirror.town.value ?? null,
    budget: () => s()?.mirror.budget.value ?? null,
    residentIds: () => [...(s()?.mirror.residents.keys() ?? [])],
    buildingsOf: (def: string) =>
      [...(s()?.mirror.buildings.values() ?? [])].filter((b) => b.def === def).map((b) => b.id),
    select: (sel: Selection | null) => {
      const session = s();
      if (session) session.ui.selection.value = sel;
    },
    openPanel: (id: string | null) => {
      const session = s();
      if (session) session.ui.panel.value = id;
    },
    setLens: (lens: Lens) => {
      const session = s();
      if (session) session.ui.lens.value = lens;
    },
    customize: (id: number | null) => {
      const session = s();
      if (session) session.ui.customize.value = id;
    },
    // Plans, requests, stories, letters and the Charter, for the co-op e2e.
    plans: () => [...(s()?.mirror.plans.values() ?? [])],
    requests: () => [...(s()?.mirror.requests.values() ?? [])],
    stories: () => [...(s()?.mirror.stories.values() ?? [])],
    storyLetters: () => s()?.mirror.letters.value ?? [],
    charter: () => s()?.mirror.charter.value ?? null,
    undo: () => s()?.undoLast(),
    undoSize: () => s()?.undo.size.value ?? 0,
    /** Shows the while-you-were-away letter built from the mocks (the real one needs a day away). */
    showMockLetter: async () => {
      const session = s();
      if (!session) return;
      const { mockAwayLetter } = await import('../ui/mocks/hamlet');
      session.ui.letter.value = { ...mockAwayLetter, seat: session.seat };
    },
    overlayMocks: async () => {
      const session = s();
      if (session) await overlayMocks(session);
    },
    /** The season views as this seat's Mirror holds them, for the e2e round trips. */
    seasons: () => {
      const m = s()?.mirror;
      if (!m) return null;
      return {
        festival: m.festival.value,
        watch: m.watch.value,
        threat: m.threat.value,
        raid: m.raid.value,
        settings: m.settings.value,
        weather: m.weather.value,
        trial: m.trial.value,
      };
    },
    /** Puts a season page on the desk from the I3 mocks ('card', 'report', 'festival', 'raid'). */
    seasonsMock: async (what: 'card' | 'report' | 'report-cross' | 'festival' | 'raid') => {
      const session = s();
      if (!session) return;
      const mk = await import('../ui/mocks/seasons');
      const ui = session.ui;
      if (what === 'card')
        ui.almanac.value = { kind: 'card', view: session.mirror.seasonCard.value ?? mk.mockSeasonCard };
      if (what === 'report') ui.almanac.value = { kind: 'report', view: mk.mockSeasonReport, page: 0 };
      if (what === 'report-cross')
        ui.almanac.value = { kind: 'report', view: mk.mockSeasonReportCross, page: 0 };
      if (what === 'festival') ui.festivalCard.value = mk.mockFestivalResult;
      if (what === 'raid') ui.raidCard.value = mk.mockRaidResult;
    },
    /**
     * Stages the County Show's judge today in this client's view, as at `hour` (null stops it):
     * the plan (path, stops, crowds) for the camera.
     */
    judge: async (hour: number | null) => {
      const session = s();
      if (!session) return null;
      const { forceJudge } = await import('../render/showPoses');
      const p = forceJudge(session.mirror, hour);
      session.renderer?.invalidate?.();
      return p;
    },
    /** The County Show's results card, from the valley's latest show or a made-up one. */
    showCard: async () => {
      const session = s();
      if (!session) return;
      const { mockShowResult } = await import('../ui/mocks/show');
      const list = session.mirror.show.value;
      session.ui.showCard.value = list[list.length - 1] ?? mockShowResult;
    },
    /**
     * Sends a mock through the session's season hook as a real update would, so it arrives as quiet
     * post in the pile ('edition', 'card', 'report', 'festival').
     */
    post: async (what: 'edition' | 'card' | 'report' | 'festival') => {
      const session = s();
      if (!session) return;
      const mk = await import('../ui/mocks/seasons');
      const ev = await import('../ui/mocks/evening');
      const { seasonsAfterUpdate } = await import('./seasonsHook');
      const change: Record<string, unknown> = { sightings: [], together: [] };
      if (what === 'edition')
        change.evening = {
          tally: ev.mockTally({ day: Math.floor(session.mirror.tick.value / 4800) }),
          lines: [
            { text: 'The well drew a crowd, and the baker sold out by eight.', seats: [], refs: [] },
            { text: 'Three folk stood for want of a seat.', seats: [], refs: [] },
          ],
          places: [],
        };
      if (what === 'card') change.seasonCard = session.mirror.seasonCard.value ?? mk.mockSeasonCard;
      if (what === 'report') change.seasonReport = mk.mockSeasonReport;
      if (what === 'festival') session.mirror.festivalResult.value = mk.mockFestivalResult;
      seasonsAfterUpdate(session, change as never);
    },
    /** The village mocks over the live village fixture; `charter` adds a board in progress. */
    villageMocks: async (opts?: { charter?: boolean }) => {
      const session = s();
      if (session) await overlayVillageMocks(session, opts);
    },
    /** Opens a story letter (the latest from the mocks or the Mirror). */
    openLetter: (index = -1) => {
      const session = s();
      const letters = session?.mirror.letters.value ?? [];
      const l = letters.at(index);
      if (session && l) session.ui.storyLetter.value = l;
      return !!l;
    },
    /** The rank-up moment, as the sim's rank.up event would show it. */
    rankUp: (rank: RankId = 'village') => {
      const session = s();
      if (session) session.ui.rankUp.value = { rank, text: '' };
    },
    /** Pulls a UI signal by name (tabs, focus) for screenshots and tests. */
    setUi: (name: string, value: unknown) => {
      const session = s();
      const sig = session?.ui[name as keyof Session['ui']] as { value: unknown } | undefined;
      if (sig && 'value' in sig) sig.value = value;
      // A card set from here is one the tester asked for, so it opens rather than waiting in the pile.
      if (session && session.ui.quiet.value.size > 0) {
        const quiet = new Map(session.ui.quiet.value);
        for (const panel of ['away', 'chapter', 'edition', 'festival-result', 'season-card', 'story-letter'])
          if (CARD_SIGNAL[panel] === name) quiet.delete(panel);
        session.ui.quiet.value = quiet;
      }
    },
    lots: () => [...(s()?.mirror.lots.values() ?? [])],
    zoneAt: (x: number, z: number) => s()?.mirror.layers.zone[z * MAP_SIZE + x] ?? 0,
    /** Open water on a tile (the seat-facing and brush playtests look for a bank). */
    waterAt: (x: number, z: number) => s()?.mirror.water(x, z) ?? 0,
    /** The road value on a tile (1 path, 2 lane, 3 street). */
    roadAt: (x: number, z: number) => s()?.mirror.road(x, z) ?? 0,
    /** The building on a tile, 0 for none (an e2e click aims beside one, not on it). */
    occupantAt: (x: number, z: number) => s()?.mirror.occupant(x, z) ?? 0,
    /** Whether a road tile is kept for evening strolling. */
    eveningAt: (x: number, z: number) => s()?.mirror.eveningStreet(x, z) ?? false,
    /** The places and gaps the Mirror holds (the &evening mocks until R2A and R2C land). */
    places: () => [...(s()?.mirror.places.values() ?? [])],
    /** The businesses as the Ledger sees them (master fields included), for e2e. */
    businesses: () => [...(s()?.mirror.businesses.values() ?? [])],
    /** Tonight's supplies view (lamps, candle-lit homes, the lamplighters), for e2e. */
    supplies: () => s()?.mirror.supplies.value ?? null,
    /** Which ground layer shows now (an inspector's own picture or a Thread's route), or null. */
    groundHighlight: () => {
      const session = s();
      return session ? topGroundLayer(session) : null;
    },
    /** The tiles the surveyor has chalked out for the card of the first days, or null. */
    chalk: () => {
      const session = s();
      return session ? groundTiles(session, 'chalk') : null;
    },
    /**
     * A cider's thread recorded in the real sim (a debug worker message): fruit from an orchard
     * through a storehouse to a cider maker, the cider back through it to a stall, 14 drunk at a place
     * and 3 households taking it home. The press, the place and its name, or null when the valley
     * lacks one of them (the grown village has them all). The sim then drifts from a room's.
     */
    threadScene: () => {
      const session = s();
      if (!session) return null;
      const m = session.mirror;
      const built = [...m.buildings.values()].filter((b) => b.stage === 'built');
      const tags = (def: string) => content.buildingById.get(def)?.tags ?? [];
      const orchard = built.find((b) => b.trade === 'orchard');
      const press = built.find((b) => b.trade === 'cider-maker');
      const store = built.find((b) => b.def === 'storehouse');
      const stall =
        built.find((b) => b.def === 'market-stall') ??
        built.find((b) => tags(b.def).includes('outlet') && b.def !== 'storehouse' && b.def !== 'granary');
      const place = [...m.places.values()].find((p) => p.source !== 'porch');
      const homes = [...new Set([...m.residents.values()].map((r) => r.homeId))]
        .filter((id) => {
          const b = m.buildings.get(id);
          return !!b && !tags(b.def).includes('outlet');
        })
        .slice(0, 3);
      if (!orchard || !press || !store || !stall || !place || homes.length < 3) return null;
      session.seedThreadsForTest([
        [orchard.id, store.id, 'fruit', 10],
        [store.id, press.id, 'fruit', 8],
        [press.id, store.id, 'cider', 9],
        [store.id, stall.id, 'cider', 9],
        [stall.id, place.id, 'cider', 14],
        ...homes.map((h) => [stall.id, h, 'cider', 2] as [number, number, string, number]),
      ]);
      return {
        press: press.id,
        place: place.id,
        placeName: place.name,
        at: [press.x, press.z] as [number, number],
      };
    },
    gaps: () => s()?.mirror.gaps.value ?? null,
    /** Interface size, 0.8 to 1.4, as the settings slider sets it. */
    setUiScale: (scale: number) => applySettings({ ...loadSettings(), uiScale: scale }),
    awayLetter: async () => (await s()?.inspect('away', s()!.seat)) ?? null,
    /** A resident's inspect detail (their round, friends), for the walk's shots and specs. */
    residentDetail: async (id: number) => (await s()?.inspect('resident', id)) ?? null,
    /** n synthetic residents wandering near the start area; returns false without a session. */
    synthResidents: (n: number, opts?: SyntheticOptions) => {
      const session = s();
      if (!session) return false;
      stopSynth?.();
      stopSynth = startSyntheticResidents(session.mirror, n, opts);
      return true;
    },
    /** Plausible runtimes for every building (piles, crops, status), and some construction sites. */
    synthRuntime: (opts?: { sites?: number; status?: boolean }) => {
      const session = s();
      if (session) fakeRuntime(session.mirror, opts);
    },
    /**
     * Dresses the village fixture as a grown village in this client's Mirror (never the sim):
     * village buildings, streets, carts, couples, babies and story characters. `dense` adds two
     * streets of homes for the 150-building budget scene. Returns what it placed.
     */
    villageShowcase: (dense = false, levels = false) => {
      const session = s();
      if (!session) return null;
      const r = villageShowcase(session.mirror, { dense, levels });
      return { buildings: r.buildings, carts: r.carts, levelRows: levels ? LEVEL_ROWS.slice() : [] };
    },
    /**
     * A City-scale stress scene in this client's Mirror (never the sim): about 1,000 of today's
     * buildings in streets, about 6,000 decor and trees, then 2,000 synthetic residents walking the
     * town (`residents` changes the number, 0 for none). Returns what it placed and where.
     */
    townShowcase: (opts: TownShowcaseOptions & { residents?: number } = {}) => {
      const session = s();
      if (!session) return null;
      const r = townShowcase(session.mirror, opts);
      const n = opts.residents ?? 2000;
      if (n > 0) {
        stopSynth?.();
        const [x0, z0, x1, z1] = r.rect;
        stopSynth = startSyntheticResidents(session.mirror, n, {
          center: [r.center[0], (z0 + z1) / 2],
          radius: Math.max(x1 - x0, z1 - z0) / 2,
        });
      }
      return r;
    },
    /**
     * What the valley on screen holds, for the grown village scene (?debug&fixture=grown) and
     * its cameras: counts, rank, the high street's center (the middle of its shop lots, else of all
     * lots, else the start area) and the box around every building, in tiles.
     */
    /**
     * The tree-covered tile (five or more tree neighbors) nearest the start area's middle, in
     * tiles, for forest-edge shots; null if the map shows none within 40 tiles.
     */
    /** How many of each wild animal the wildlife layer drew last frame. */
    wildlife: () => ({ ...wildlifeShown }),
    wildlifeSpots: () => wildlifeSpots.map((w) => [...w]),
    wildlifePlanned: () => ({ ...wildlifePlanned }),
    /** Moves the wildlife's own clock on (shots in the slow software renderer). */
    wildlifeSkip: (seconds: number, hold?: boolean, days?: number) => {
      wildlifeSkip.seconds += seconds;
      if (hold !== undefined) wildlifeSkip.hold = hold;
      // Plans the wildlife as on a later day (shots that need a morning the deer are out).
      if (days !== undefined) wildlifeSkip.days = days;
    },
    forestEdge: (): [number, number] | null => {
      const m = s()?.mirror;
      if (!m) return null;
      const [x0, z0, x1, z1] = m.meta.startArea;
      const cx = Math.floor((x0 + x1) / 2);
      const cz = Math.floor((z0 + z1) / 2);
      let best: [number, number] | null = null;
      let bd = Infinity;
      for (let z = Math.max(1, cz - 40); z < Math.min(MAP_SIZE - 1, cz + 40); z++)
        for (let x = Math.max(1, cx - 40); x < Math.min(MAP_SIZE - 1, cx + 40); x++) {
          if (!m.tree(x, z)) continue;
          let n = 0;
          for (let dz = -1; dz <= 1; dz++)
            for (let dx = -1; dx <= 1; dx++) if ((dx || dz) && m.tree(x + dx, z + dz)) n++;
          const d = (x - cx) ** 2 + (z - cz) ** 2;
          if (n >= 5 && d < bd) {
            bd = d;
            best = [x, z];
          }
        }
      return best;
    },
    grownInfo: () => {
      const m = s()?.mirror;
      if (!m) return null;
      const lots = [...m.lots.values()];
      const shops = lots.filter((l) => l.zone === 'shops');
      const mid = (ls: typeof lots): [number, number] => {
        let x = 0;
        let z = 0;
        for (const l of ls) {
          x += l.x + l.w / 2;
          z += l.z + l.d / 2;
        }
        return [x / ls.length, z / ls.length];
      };
      const [sx0, sz0, sx1, sz1] = m.meta.startArea;
      const street = shops.length
        ? mid(shops)
        : lots.length
          ? mid(lots)
          : ([(sx0 + sx1 + 1) / 2, (sz0 + sz1 + 1) / 2] as [number, number]);
      let box: [number, number, number, number] = [sx0, sz0, sx1 + 1, sz1 + 1];
      for (const b of m.buildings.values())
        box = [Math.min(box[0], b.x), Math.min(box[1], b.z), Math.max(box[2], b.x), Math.max(box[3], b.z)];
      // The door of the built business nearest the high street (else any grown building):
      // the point on its facade at the entrance, in the tile units `look` takes (it adds the half
      // tile), and the absolute yaw that puts the camera on the road side, facing the door.
      let door: { x: number; z: number; yaw: number } | null = null;
      for (const pickTrade of [true, false]) {
        let best = Infinity;
        for (const b of m.buildings.values()) {
          if (b.lot === undefined || (pickTrade && !b.trade)) continue;
          const def = content.buildingById.get(b.def);
          if (!def) continue;
          const [ex, ez] = entranceTiles(def, b.x, b.z, b.rot as Rot4).entrance;
          const [fx, fz] = facing(b.rot as Rot4);
          const d = (ex - street[0]) ** 2 + (ez - street[1]) ** 2;
          if (d >= best) continue;
          best = d;
          door = { x: ex + fx * 0.5, z: ez + fz * 0.5, yaw: Math.atan2(fx, fz) };
        }
        if (door) break;
      }
      return {
        door,
        residents: m.residents.size,
        buildings: m.buildings.size,
        decor: m.decor.size,
        trees: m.treeCount(),
        lots: lots.length,
        shopLots: shops.length,
        rank: m.charter.value?.rank ?? null,
        street,
        box,
        center: [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2] as [number, number],
      };
    },
    /** The doings by the hour now: who is on a doorstep doing what, the games, the dogs' count. */
    doings: () => {
      const d = doingsState();
      return {
        doors: [...d.doors.values()].map((p) => [
          p.id,
          p.doing,
          +p.x.toFixed(2),
          +p.z.toFixed(2),
          p.home.x,
          p.home.z,
          p.home.fx,
          p.home.fz,
        ]),
        games: [...d.games.values()].map((g) => [g.id, g.game, g.index, g.n]),
        outings: d.outings,
      };
    },
    /**
     * Spots for the living village's shots, in world tiles: the home door
     * with open ground before it and the most other home doors within five tiles (and the camera's
     * yaw that faces it), the bench
     * nearest it, and where the most children are out right now (the home spot when none are).
     */
    p5eSpots: () => {
      const m = s()?.mirror;
      if (!m) return null;
      const doors: [number, number, number, number][] = [];
      for (const h of m.households.values()) {
        const b = m.buildings.get(h.homeId);
        const def = b && content.buildingById.get(b.def);
        if (!b || !def) continue;
        const [ex, ez] = entranceTiles(def, b.x, b.z, b.rot as Rot4).entrance;
        const [fx, fz] = facing(b.rot as Rot4);
        doors.push([ex + 0.5 + fx * 0.5, ez + 0.5 + fz * 0.5, fx, fz]);
      }
      // Open ground before the door (five tiles out, three wide), so nothing stands in front of it.
      const open = (x: number, z: number) => !m.occupant(x, z) && !m.water(x, z);
      const clear = doors.filter((d) => {
        const [fx, fz] = [d[2], d[3]];
        const tx = Math.floor(d[0] - fx * 0.25);
        const tz = Math.floor(d[1] - fz * 0.25);
        for (let k = 1; k <= 5; k++)
          for (let w = -1; w <= 1; w++) if (!open(tx + fx * k - fz * w, tz + fz * k + fx * w)) return false;
        return true;
      });
      let home: [number, number] = m.meta.startArea.slice(0, 2) as [number, number];
      let homeYaw = 0.5;
      let most = -1;
      for (const d of clear) {
        let n = 0;
        for (const o of doors) if ((o[0] - d[0]) ** 2 + (o[1] - d[1]) ** 2 < 25) n++;
        if (n > most) {
          most = n;
          home = [d[0], d[1]];
          homeYaw = Math.atan2(d[2], d[3]);
        }
      }
      let bench: [number, number] = home;
      let bd = Infinity;
      for (const d of m.decor.values()) {
        if (d.def !== 'bench') continue;
        const x = d.fx / TILE_FP;
        const z = d.fz / TILE_FP;
        const dd = (x - home[0]) ** 2 + (z - home[1]) ** 2;
        if (dd < bd) {
          bd = dd;
          bench = [x, z];
        }
      }
      const cells = new Map<number, [number, number, number]>();
      const L = m.agents.latest;
      for (let o = 0; o + AGENT_STRIDE <= L.length; o += AGENT_STRIDE) {
        if (m.residents.get(L[o]!)?.stage !== 'child') continue;
        const key = Math.floor(L[o + 1]! / 4) * 1024 + Math.floor(L[o + 2]! / 4);
        const c = cells.get(key) ?? [0, 0, 0];
        cells.set(key, [c[0] + 1, c[1] + L[o + 1]!, c[2] + L[o + 2]!]);
      }
      let play: [number, number] = home;
      let pn = 0;
      for (const c of cells.values())
        if (c[0] > pn) {
          pn = c[0];
          play = [c[1] / c[0], c[2] / c[0]];
        }
      return { home, homeYaw, bench, play, children: pn };
    },
    /** The three-tile cell with the most folk out of doors, in world tiles, for shots. */
    p6gFolk: () => {
      const m = s()?.mirror;
      if (!m) return null;
      const cells = new Map<number, [number, number, number]>();
      const L = m.agents.latest;
      for (let o = 0; o + AGENT_STRIDE <= L.length; o += AGENT_STRIDE) {
        const key = Math.floor(L[o + 1]! / 3) * 1024 + Math.floor(L[o + 2]! / 3);
        const c = cells.get(key) ?? [0, 0, 0];
        cells.set(key, [c[0] + 1, c[1] + L[o + 1]!, c[2] + L[o + 2]!]);
      }
      let best: [number, number, number] | null = null;
      for (const c of cells.values()) if (!best || c[0] > best[0]) best = c;
      return best ? [best[1] / best[0], best[2] / best[0], best[0]] : null;
    },
    /** Where the animals are for the shots: [x, z, yaw] by kind, from the layers' own lists. */
    p6gSpots: () => {
      const r = s()?.renderer as unknown as { layer(id: string): { spots?: () => Record<string, number[]> } };
      const out: Record<string, number[]> = {};
      for (const id of ['animals', 'pets', 'carts']) Object.assign(out, r?.layer(id).spots?.() ?? {});
      return out;
    },
    /** The figures' near level on (the preset's distance) or off, for before and after shots. */
    p6gNear: (on: boolean) => {
      const r = s()?.renderer;
      if (!r) return;
      const quality = (r as unknown as { quality: keyof typeof QUALITY_PRESETS }).quality;
      r.setFigureNear(on ? QUALITY_PRESETS[quality].figureNear : 0);
    },
    /** Makes all that the beasts are drawn from up close now, and does not wait for idle moments (pictures, render/ahead.ts). */
    makeAhead: () => s()?.renderer?.makeAhead(),
    /** What has been made in idle moments: milliseconds in all, the longest at once, how many things, and how many are to come. */
    ahead: () => {
      const a = s()?.renderer?.ahead;
      return a ? { ...a.spent, left: a.left } : null;
    },
    /**
     * The perf run (see app/perf.ts): each preset in turn, a scripted camera path then a rest,
     * logged and returned as a Markdown table. Paste `await __qoti.perf()` in the console.
     */
    perf: async (opts?: PerfOptions) => {
      const r = s()?.renderer;
      return r ? runPerf(r, opts) : null;
    },
    /** Triangles per render layer from the current camera (app/perf.ts). */
    layerTriangles: () => {
      const r = s()?.renderer;
      return r ? layerTriangles(r) : null;
    },
    /** Draw calls per render layer from the current camera (the same pass as layerTriangles). */
    layerDraws: () => {
      const r = s()?.renderer;
      return r ? layerTriangles(r, true) : null;
    },
    /**
     * What dropped the still-frame cache so far, per static layer (`renderer` for changes from
     * outside a layer). A resting view should add nothing here.
     */
    staticChanges: () => {
      const r = s()?.renderer;
      return r ? Object.fromEntries(r.staticChanges) : null;
    },
    /**
     * The ground AO texture's last rebuild (ms, texels written, rebuilds so far) and its light
     * at a world point, if given.
     */
    groundAo: (x?: number, z?: number) => {
      const r = s()?.renderer as unknown as { layers?: { id: string; ao?: GroundAo | null }[] } | undefined;
      const ao = r?.layers?.find((l) => l.id === 'terrain')?.ao;
      if (!ao) return null;
      return {
        ms: ao.lastMs,
        texels: ao.lastTexels,
        rebuilds: ao.rebuilds,
        ...(x !== undefined && z !== undefined ? { light: ao.sample(x, z) } : {}),
      };
    },
    /**
     * CPU milliseconds per call of one render layer's `frame` (by id, such as `agents`), over
     * `n` calls with a 1/60 s step; for timing a crowd before and after a change.
     */
    layerCpu: (id: string, n = 200) => {
      const r = s()?.renderer as unknown as
        { layers?: { id: string; frame?: (dt: number) => boolean }[] } | undefined;
      const layer = r?.layers?.find((l) => l.id === id);
      if (!layer?.frame) return null;
      for (let i = 0; i < 20; i++) layer.frame(1 / 60);
      const t0 = performance.now();
      for (let i = 0; i < n; i++) layer.frame(1 / 60);
      return (performance.now() - t0) / n;
    },
    /** Folk sitting on benches, chatting and waving, in this client's Mirror, for art review. */
    /** Decor pieces at exact spots, with folk by them, in this client's Mirror (art review). */
    decorShowcase: (pieces: ShowcasePiece[], folk: ShowcaseFolk[] = []) => {
      const session = s();
      if (!session) return null;
      const r = decorShowcase(session.mirror, pieces, folk);
      return { pieces: r.pieces, folk: r.folk };
    },
    folkShowcase: (x?: number, z?: number) => {
      const session = s();
      if (!session) return null;
      const r = folkShowcase(session.mirror, x, z);
      return { center: r.center, folk: r.folk };
    },
    /** Children at play on open ground near the camera (games in turn when given), in this Mirror only. */
    doingsShowcase: (games?: (GameKind | 'none')[]) => {
      const session = s();
      const r = session?.renderer;
      if (!session || !r) return null;
      const m = session.mirror;
      const free = (x: number, z: number) => !m.occupant(x, z) && !m.water(x, z) && !m.tree(x, z);
      for (const [x0, z0] of nearbyTiles(session, 30)) {
        let ok = true;
        for (let z = z0 - 1; ok && z <= z0 + 6; z++)
          for (let x = x0 - 1; ok && x <= x0 + 9; x++) ok = free(x, z);
        if (!ok) continue;
        const res = doingsShowcase(m, x0 + 0.5, z0 + 0.5, games);
        return { center: res.center, children: res.children };
      }
      return null;
    },
    /** A hill of paths, lanes, a street and stairs in this client's Mirror, for road art review. */
    roadsShowcase: (x?: number, z?: number) => {
      const session = s();
      return session ? roadsShowcase(session.mirror, x, z) : null;
    },
    /** A hillside street of buildings on straddled levels, for reviewing how they sit on the ground. */
    fitShowcase: (x?: number, z?: number) => {
      const session = s();
      return session ? fitShowcase(session.mirror, x, z) : null;
    },
    /** A synthetic block with rows, gardens, corners and a stepped row, for the street look. */
    streetsShowcase: (x?: number, z?: number) => {
      const session = s();
      return session ? streetsShowcase(session.mirror, x, z) : null;
    },
    /** Every I3 building, defense and festival piece side by side, for art review. */
    seasonsShowcase: (x?: number, z?: number) => {
      const session = s();
      return session ? seasonsShowcase(session.mirror, x, z) : null;
    },
    /**
     * Shows a festival live in this client's Mirror and has every resident dance at its site (for
     * screenshots; the sim never hears of it). Off puts it back.
     */
    festivalLive: (on: boolean) => {
      const m = s()?.mirror;
      if (!m || !m.festival.value) return false;
      m.festival.value = { ...m.festival.value, live: on };
      setFestivalForce(on);
      return true;
    },
    /**
     * Starts a moment now in this client's view (a wedding walk, a new baby's doorstep, the
     * harvest supper, the first snow morning), for shots and e2e; null stops it. The sim never hears.
     */
    moment: (kind: MomentKind | null, ago = 0) => {
      const m = s()?.mirror;
      if (!m) return false;
      forceMoment(kind, m.tick.value - ago);
      return true;
    },
    /**
     * A Charter claimed `ago` ticks ago in this client's view (the gathering at the town hall and
     * the bunting), for shots and e2e; null stops it. The sim never hears. Returns the plan's crowd.
     */
    proclaim: (ago: number | null = 0) => {
      const m = s()?.mirror;
      if (!m) return null;
      forceProclamation(ago === null ? null : m.tick.value - ago);
      const p = proclamationAt(m as unknown as MomentReads, m.tick.value);
      return p
        ? {
            at: gatheringSpot(p),
            folk: p.folk.map((f) => f.id),
            spans: p.spans.length,
            from: p.from,
            to: p.to,
          }
        : null;
    },
    /** Plans the music as at this hour and leaves the light alone (null follows the clock); for the numbers. */
    musiciansHour: (hour: number | null) => setMusiciansHour(hour),
    /**
     * The things people do now: each doing's figures (who, what, at the place or on the way,
     * the place and its facing, the card's line), the field hands, the round's sitters and greeters.
     */
    leisure: () => {
      const m = s()?.mirror;
      if (!m) return null;
      const st = leisureState();
      return {
        plans: [...st.plans.values()].map((p) => ({
          id: p.id,
          kind: p.kind,
          what: p.site.what,
          // The field's or the trade's work, the garden's watering or snipping.
          work:
            p.kind === 'trade'
              ? TRADE_ORDER[p.variant]
              : p.kind === 'field'
                ? FIELD_ORDER[p.variant]
                : p.kind === 'garden'
                  ? ['water', 'snip'][p.variant]
                  : p.kind,
          from: p.from,
          x: p.site.x,
          z: p.site.z,
          heading: p.site.heading,
          words: stagedLeisureDoing(m, p.id),
          at: leisureArrived(p.id),
        })),
        fields: [...st.fields.values()].map((f) => ({ id: f.id, work: f.work, x: f.x, z: f.z })),
        sits: [...st.sits.values()].map((p) => ({ id: p.id, on: p.on, x: p.x, z: p.z, heading: p.heading })),
        greets: [...st.greets.values()].map((g) => [g.id, g.other]),
        runs: st.runs,
        sites: [...sitesOf(m).byKind].map(([k, v]) => [k, v.length]),
      };
    },
    /**
     * Plans only this doing, at any hour and weather, every place of it taken up (null: as
     * usual); `work` picks a trade's work or the garden's 'water' or 'snip' where a place offers it.
     */
    forceLeisure: (kind: LeisureKind | null, work: string | null = null) => {
      setLeisureForce(kind, work);
      // The shots: nobody left walking home from the doing forced before.
      resetLeisurePoses();
    },
    /** Shots: every figure on its way out to a doing is put at its place now. */
    leisureArrive: () => leisureArriveAll(),
    /** Grown residents seated on these seat pieces (decor ids) in this Mirror's frames, as the round seats them. */
    sitters: (pieceIds: number[]) => {
      const m = s()?.mirror;
      if (!m) return null;
      const pieces = pieceIds.map((id) => m.decor.get(id)).filter((d) => d !== undefined);
      return sittersShowcase(m, pieces).ids;
    },
    /** Today's band at the bandstand as staged (shots and e2e): players, listeners, the loop. */
    band: () => {
      const m = s()?.mirror;
      return m ? { ...bandPlanOf(m), tick: musicTick(m.tick.value) } : null;
    },
    /** The musicians out now and the carolers (shots and e2e): place or 'street', who, where. */
    musicians: () => {
      const m = s()?.mirror;
      if (!m) return [];
      const plan = musicPlanOf(m);
      const t = musicTick(m.tick.value);
      const out: { place: string; who: number[]; x: number; z: number; heading?: number; stops?: number }[] =
        buskersAt(plan, t).map((b) => ({ place: b.place, who: [b.who], x: b.x, z: b.z, heading: b.heading }));
      const at = plan.carol ? carolAt(plan.carol, t) : null;
      if (plan.carol && at)
        out.push({
          place: 'street',
          who: plan.carol.singers,
          x: at.x,
          z: at.z,
          stops: plan.carol.stops.length,
        });
      return out;
    },
    /** The moments planned now, each with a place to look from (shots and e2e). */
    moments: () => {
      const m = s()?.mirror;
      if (!m) return [];
      return momentsAt(m as unknown as MomentReads, m.tick.value).map((p) => ({
        kind: p.kind,
        key: p.key,
        at: momentSpot(p),
        people: momentPeople(p),
        ...(p.kind === 'wedding' ? { path: p.path, outTicks: p.outTicks } : {}),
      }));
    },
    /**
     * The gatherings in the view, and the guests drawn sitting now (outdoors, at their seat: the
     * agents layer's pose provider seats them there), for the e2e and shots.
     */
    gatherings: () => {
      const m = s()?.mirror;
      if (!m) return { list: [], seated: [] };
      const frame = m.agents.latest;
      const seats = gatheringSeats();
      const seated: number[] = [];
      for (let o = 0; o + AGENT_STRIDE <= frame.length; o += AGENT_STRIDE) {
        const seat = seats.get(frame[o]!);
        if (
          seat &&
          Math.abs(seat.x - frame[o + 1]!) <= SEAT_REACH &&
          Math.abs(seat.z - frame[o + 2]!) <= SEAT_REACH
        )
          seated.push(frame[o]!);
      }
      return { list: m.gatherings.value, seated: seated.sort((a, b) => a - b) };
    },
    /** The first tile ringing the town hall, four out or further, where the Gather tool would set `kind`. */
    gatheringSite: (kind: 'picnic' | 'tea' = 'picnic'): [number, number] | null => {
      const m = s()?.mirror;
      if (!m) return null;
      const hall = [...m.buildings.values()].find((b) => b.def === 'town-hall');
      if (!hall) return null;
      for (let r = 4; r < 24; r++)
        for (let i = -r; i <= r; i++)
          for (const [x, z] of [
            [hall.x + i, hall.z - r],
            [hall.x + r, hall.z + i],
            [hall.x - i, hall.z + r],
            [hall.x - r, hall.z - i],
          ] as const)
            if (gatherBlocked(m, kind, x, z) === null) return [x, z];
      return null;
    },
    /** A fireworks show over a point (or the town's middle), as for a rank-up. */
    fireworks: (x?: number, z?: number, skip?: number) => {
      const r = s()?.renderer as unknown as
        | { layers?: { id: string; fireworks?: (x?: number, z?: number, skip?: number) => void }[] }
        | undefined;
      const layer = r?.layers?.find((l) => l.id === 'festival-fx');
      layer?.fireworks?.(x, z, skip);
      return !!layer;
    },
    /** A made-up charm field for overlay screenshots (until the charm system runs). */
    synthCharm: () => {
      const session = s();
      if (session) fakeCharm(session.mirror);
    },
    /** The renderer, for render tests (overlays, bubbles, follow, stats). */
    renderer: () => s()?.renderer ?? null,
    /**
     * V4A's test scene for the R3F handshake (render/lampSequence.ts): lamps lighting one by
     * one at rest about the view's focus (or `center`), a light map change each. Returns how many
     * lamps it will light; `lampSequenceLit()` counts the lit ones, `lampSequenceStop()` puts them out.
     */
    lampSequence: (opts: Partial<LampSequenceOptions> = {}) => {
      const r = s()?.renderer;
      if (!r) return 0;
      lamps?.stop();
      const f = r.env.focus;
      const o: LampSequenceOptions = { center: [f.x, f.z], ...opts };
      lamps = startLampSequence(r, o);
      return Math.max(1, Math.floor(o.count ?? 12));
    },
    lampSequenceLit: () => lamps?.lit() ?? 0,
    lampSequenceStop: () => {
      lamps?.stop();
      lamps = null;
    },
    /** The sky's moon as drawn: toward it, its phase, size, amber, how far it is up, its lit share. */
    moon: () => ({ at: SKY_MOON.value.toArray(), look: SKY_MOON_LOOK.value.toArray() }),
    /** The birds drawn on the last frame, and where: the storks' chimney, the swallows, the geese. */
    birds: () => ({
      shown: { ...birdsShown },
      stork: birdsSpots.stork,
      swallows: [...birdsSpots.swallows],
      geese: birdsSpots.geese,
      clatter: birdsSpots.clatter,
      rooks: birdsSpots.rooks,
      kestrel: birdsSpots.kestrel,
      owl: birdsSpots.owl,
      robin: birdsSpots.robin,
    }),
    /** Shots: where to look for a kind of bird now ([x, z]), or null. */
    birdsShow: (what: string): number[] | null =>
      what === 'stork'
        ? birdsSpots.stork
        : what === 'swallows'
          ? (birdsSpots.swallows[0] ?? null)
          : what === 'geese'
            ? birdsSpots.geese
            : null,
    /** The weathervanes, clocks and kites drawn on the last frame, and where the first kite flies. */
    windToys: () => ({ ...windToysShown }),
    /** Shots: holds a shooting star part way across the sky toward (dx, dz), or lets it go (no arguments). */
    star: (dx?: number, dz?: number) => {
      starForce.bearing = dx === undefined || dz === undefined ? null : Math.atan2(dx, dz);
    },
    /** Moves the birds' clock on (the software renderer crawls). */
    birdsSkip: (seconds: number, hold?: boolean) => {
      birdsSkip.seconds += seconds;
      if (hold !== undefined) birdsSkip.hold = hold;
    },
    /** Shots: turns the camera (no glide) to look along (dx, dz) over the ground. */
    face: (dx: number, dz: number) => {
      const r = s()?.renderer;
      if (!r) return;
      const now = (r.rig as unknown as { goal: { yaw: number } }).goal.yaw;
      r.rig.rotateBy(Math.atan2(-dx, -dz) - now, 0);
      r.rig.snap();
    },
    /** Jumps the camera (no glide) to look at a tile from `distance`, for screenshots. */
    look: (x: number, z: number, distance: number, turn = 0, tilt = 0) => {
      const r = s()?.renderer;
      r?.focus(x, z, distance);
      // Optional turn and tilt (radians, relative to the current view).
      r?.rig.rotateBy(turn, tilt);
      r?.rig.snap();
    },
    /**
     * Look checks only: overwrites a rect of a map layer in this client's mirror (never the
     * sim), for art that has no sim behind it yet, such as fields and crops. `value` may be a
     * function of the tile.
     */
    paintLayer: (
      layer: string,
      x0: number,
      z0: number,
      x1: number,
      z1: number,
      value: number | ((x: number, z: number) => number),
    ) => {
      const m = s()?.mirror;
      if (!m) return;
      const w = x1 - x0 + 1;
      const name = layer as LayerName;
      const data =
        m.layers[name] instanceof Int32Array
          ? new Int32Array(w * (z1 - z0 + 1))
          : new Uint8Array(w * (z1 - z0 + 1));
      for (let z = z0; z <= z1; z++)
        for (let x = x0; x <= x1; x++)
          data[(z - z0) * w + (x - x0)] = typeof value === 'function' ? value(x, z) : value;
      m.apply({ t: m.lastTurn.value, events: [], patches: [{ layer: name, rect: [x0, z0, x1, z1], data }] });
    },
    /** The water tile nearest the start area center, or null. */
    /** Whether a tile is water, and the start area rect, for screenshot scripts. */
    isWater: (x: number, z: number) => !!s()?.mirror.water(x, z),
    startArea: () => s()?.mirror.meta.startArea ?? null,
    nearestWater: () => {
      const m = s()?.mirror;
      if (!m) return null;
      const [x0, z0, x1, z1] = m.meta.startArea;
      const cx = Math.floor((x0 + x1) / 2);
      const cz = Math.floor((z0 + z1) / 2);
      for (let r = 1; r < m.size; r++) {
        for (let dz = -r; dz <= r; dz++) {
          for (let dx = -r; dx <= r; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dz)) === r && m.water(cx + dx, cz + dz)) {
              return [cx + dx, cz + dz] as [number, number];
            }
          }
        }
      }
      return null;
    },
    /**
     * The sound engine, once the first gesture started it. `state` is the audio context's
     * ('none' before the first gesture), `gains` the bus targets the sliders set, `playing` the
     * music style and the ambience voices, `cost` main-thread milliseconds per update.
     */
    audio: {
      state: () => audioEngine()?.ctx.state ?? 'none',
      gains: () => audioEngine()?.gains() ?? null,
      playing: () => audioEngine()?.playing() ?? null,
      cost: () => {
        const c = audioEngine()?.cost ?? [];
        return c.length ? c.reduce((a, b) => a + b, 0) / c.length : 0;
      },
      pending: () => audioEngine()?.bank.pending ?? 0,
      cue: (id: SoundCueId) => audio().cue(id),
      /** Rings the town hall's chime now (the motif's opening, or all of it with `full`). */
      chime: (full = false) => ringChime(full),
    },
  };
  (window as unknown as { __qoti: typeof hook }).__qoti = hook;
}
