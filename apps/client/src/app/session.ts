import { signal } from '@preact/signals';
import { content } from '@qoti/content';
import type { ErrorCode, PresenceMsg, RosterEntry, S2C, ValleyMeta, Welcome } from '@qoti/protocol';
import {
  base64ToBytes,
  SIM_VERSION,
  TILE_FP,
  calendar,
  MAX_NOTE_CHARS,
  TICKS_PER_DAY,
  type Command,
  type InspectKind,
  type MemoriesAtStake,
  type ThreadSubject,
  type ThreadView,
  type InspectResult,
  type SeatId,
  type Speed,
  type Turn,
} from '@qoti/sim';
import type { Selection, ToolContext, UiApi } from '../input/context';
import { ToolManager } from '../input/manager';
import { askRemoval } from '../input/removal';
import { MemoryGate, nearMemories } from '../input/stake';
import { stakeQuestion } from '../input/stakeWords';
import { startDuets } from './duet';
import { asksFirst } from './duetGuard';
import { startStroll } from './stroll';
import { startTeaBreak } from './teaBreakHost';
import { reportCrash } from './crash';
import { FrameSampler } from './frameSampler';
import { perfMachine } from './perf';
import { reportStore } from '../net/reports';
import { loadSettings } from '../ui/settings';
import type { PointerInfo } from '../input/tool';
import type { RoomConnection } from '../net/connection';
import { LocalRoom } from '../net/local';
import { moveValleyOnline } from './moveOnline';
import { downloadBytes, valleyFileName } from './valleyFile';
import { OnlineRoom } from '../net/online';
import type { RenderApi } from '../render/api';
import { Renderer } from '../render/renderer';
import { selectionGone } from './selectionGone';
import { setNoteAsker, setPingSender, type PingKind } from '../ui/pingBus';
import { loadProfile, profileUpdate } from './profile';
import { Mirror, type MirrorChange } from '../state/mirror';
import { UndoStack, type UndoEntry } from '../state/undo';
import { rejectText, rejectTextFor, undoText } from '../ui/messages';
import { panels, toggleBook } from '../ui/panels';
import { sketchWith } from '../ui/plans';
import { posterUpText } from '../ui/seasons';
import { introduceCard } from '../ui/table/introduction';
import { tableKey } from '../ui/table/turn';
import { walkKey } from '../ui/walk/evening';
import { copy } from '../ui/copy';
import { INPUT_COPY } from '../input/copy';
import { buildingChoices, buildingLock, mirrorEra, shelfNews } from '../input/catalog';
import { createUiState } from '../ui/state';
import type { InitSource } from '../worker/messages';
import { SimHost } from '../worker/host';
import { listRecent, updateRecent } from './recent';
import { initialQuality } from './quality';
import { audio } from '../audio/api';
import { cueForCommand } from '../audio/cues/index';
import { installAudio } from '../audio/install';
import { announceRankUp, stingersAfterUpdate } from './stingersHook';
import { eraAfterUpdate } from './eraHook';
import { projectsAfterUpdate } from './projectsHook';
import { seasonsAfterUpdate, seasonsEscape } from './seasonsHook';
import { showAfterUpdate } from './showHook';
import { postQuietly } from '../ui/cards';
import { openOn } from '../ui/firstDays/camera';
import { earshot } from '../ui/memories/Overheard';
import { overhear } from '../ui/memories/hearsay';
import { carryChaptersSeen } from '../ui/chapter';
import { carryErasSeen } from '../ui/era';
import { markNewsRead, readSeen, unreadNews, WHATS_NEW } from '../ui/whatsNew';
import { loadSnapshots, photoApi, snapshotsAfterUpdate } from './snapshots';

export interface SessionTarget {
  valleyId: string;
  seat: SeatId;
  token: string;
  mode: 'online' | 'solo';
  /** Invite fragment for seat 1, when this device created the valley. */
  invite?: string;
}

/** Cursor updates go out at most this often (the room allows PRESENCE_PER_SECOND). */
const PRESENCE_MS = 100;
/** Positions are sent to a 32nd of a tile: smooth enough to glide, short on the wire. */
const PRESENCE_STEPS = 32;
/** A pointer that leaves the valley for this long (onto a book, out of the window) is away. */
const AWAY_MS = 1500;
const SEASON_NAMES = ['Spring', 'Summer', 'Fall', 'Winter'] as const;
/** The kinds of notice that join the Hearth's news; the rest have a card or a toast of their own. */
const NEWS_KINDS: ReadonlySet<string> = new Set([
  'bench',
  'duet',
  'festival',
  'gathering',
  'letter',
  'meeting',
  'memory',
  'riddle',
]);

const ROOM_ERRORS: Partial<Record<ErrorCode, string>> = {
  BAD_TOKEN: 'That invite does not open this valley.',
  NOT_FOUND: 'That valley is not on this relay.',
  OLD_VALLEY: copy.title.oldValley,
  VERSION_MISMATCH: 'You and your partner are on different versions. Reload both tabs.',
  SEAT_TAKEN: 'Someone is already sitting in that seat.',
};

/**
 * One valley being played: the room connection, the sim worker, the Mirror, the renderer and
 * the tools. Boot: connect, welcome, worker init (seed or snapshot plus catch-up), mirror,
 * renderer and UI, then live turns flow to the worker.
 */
export class Session {
  readonly mirror = new Mirror();
  readonly host = new SimHost();
  readonly ui = createUiState();
  readonly phase = signal<'connecting' | 'loading' | 'ready' | 'failed'>('connecting');
  readonly error = signal<string | null>(null);
  /** The room answered OLD_VALLEY; the view returns to the title screen, where it is grayed. */
  oldValley = false;
  readonly valley = signal<ValleyMeta | null>(null);
  readonly roster = signal<RosterEntry[]>([]);
  connection: RoomConnection | null = null;
  renderer: Renderer | null = null;
  /** Tears down the audio engine when leaving the valley. */
  private stopAudio: (() => void) | null = null;
  private stopStroll: (() => void) | null = null;
  tools: ToolManager | null = null;
  /** For the debug hook and tests: hashes by turn, first sight of entities, submit times. */
  readonly debug = {
    lastHash: null as { t: number; h: string } | null,
    hashes: new Map<number, string>(),
    firstSeen: new Map<string, number>(),
    lastSubmitAt: 0,
    resyncs: 0,
  };
  private container: HTMLElement | null = null;
  private pointerAt = { x: innerWidth / 2, y: innerHeight / 2 };
  /** The ground point the pointer rests over (tiles), or null: the gap pins near it open up. */
  readonly hoverSpot = signal<{ x: number; z: number } | null>(null);
  private presence = {
    key: '',
    sentAt: 0,
    timer: 0 as ReturnType<typeof setTimeout> | 0,
    away: 0 as ReturnType<typeof setTimeout> | 0,
  };
  private lastSpeed: Speed = 1;
  private profileSynced = false;
  private seatMet = false;
  private nextToast = 1;
  private resyncTimes: number[] = [];
  private readonly onPageHide = () => {
    this.frameSampler?.flush();
    this.connection?.close();
  };
  /** Frame times from ordinary play, for the builders (app/frameSampler.ts). */
  frameSampler: FrameSampler | null = null;
  /** Leaving the tab is a good moment to keep a snapshot; a closing tab rarely gets the chance. */
  private readonly onVisibility = () => {
    if (document.visibilityState === 'hidden' && this.phase.value === 'ready') {
      this.rememberClock();
      void this.uploadSnapshot();
    }
  };

  /** The season, day and partner the title's Continue card shows (this device's own record). */
  private rememberClock(): void {
    const cal = calendar(this.mirror.tick.value);
    const partner = this.mirror.seats.value.find(
      (s) => s.seat !== this.seat && s.name.trim() && !/^Player \d+$/.test(s.name),
    )?.name;
    updateRecent(this.target.valleyId, {
      season: cal.season,
      day: cal.day,
      year: cal.year,
      ...(partner ? { partner } : {}),
    });
  }

  /** This seat's own undo stack (Ctrl+Z). */
  readonly undo: UndoStack;
  private nextLetter = 1;

  constructor(readonly target: SessionTarget) {
    this.undo = new UndoStack(target.seat);
  }

  /** The renderer as the UI sees it (highlight, focus, follow), or null before it mounts. */
  get render(): RenderApi | null {
    return this.renderer;
  }

  /** Full detail for an inspector or the away letter, from the sim worker. */
  inspect(kind: InspectKind, id: number): Promise<InspectResult> {
    return this.host.inspect(kind, id);
  }

  /** The Thread for a subject, from the sim worker. */
  thread(subject: ThreadSubject): Promise<ThreadView | null> {
    return this.host.thread(subject);
  }

  get seat(): SeatId {
    return this.target.seat;
  }

  async start(container: HTMLElement): Promise<void> {
    this.container = container;
    this.host.onUpdate = (u) => this.afterUpdate(this.mirror.apply(u));
    this.host.onAgents = (t, data) => this.mirror.applyAgents(t, data, performance.now());
    this.host.onHash = (t, h) => {
      this.debug.lastHash = { t, h };
      this.debug.hashes.set(t, h);
      this.connection?.sendHash(t, h);
    };
    this.host.onError = (message, stack) => {
      // Kept with the valley for the builders (app/crash.ts); the session's own failure card
      // says what the player needs to know.
      const err = new Error(message);
      if (stack) err.stack = stack;
      void reportCrash(err, 'worker', { show: false });
      this.fail(`The simulation stopped: ${message}`);
    };
    try {
      this.connection =
        this.target.mode === 'online' ? new OnlineRoom(this.target) : await LocalRoom.open(this.target);
    } catch (err) {
      this.fail(`Could not open the valley: ${err instanceof Error ? err.message : String(err)}`);
      return;
    }
    const c = this.connection;
    c.onWelcome((w) => void this.welcome(w));
    c.onTurn((turn: Turn) => {
      this.undo.sawTurn(turn);
      if (this.heldTurns) this.heldTurns.push(turn);
      else this.host.turns([turn]);
    });
    c.onPresence((p) => this.onPresence(p));
    c.onNeedSnapshot(() => void this.uploadSnapshot());
    c.onResync((r) => void this.resync(r));
    c.onReloadRequired(() => {
      this.toast('The valley has a newer version. Reload the page to keep building.');
    });
    c.onError((code, message) => {
      if (code === 'OLD_VALLEY') {
        updateRecent(this.target.valleyId, { old: true });
        this.oldValley = true;
      }
      const text = ROOM_ERRORS[code] ?? message;
      if (this.phase.value === 'ready') this.toast(text);
      else this.fail(text);
    });
    c.status.subscribe((status) => {
      if (status === 'offline' && this.phase.value === 'connecting') {
        this.fail('Could not reach the relay. Is the dev server running?');
      }
    });
    addEventListener('pagehide', this.onPageHide);
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  /** After a desync: start over from the room's trusted snapshot, quietly, then carry on. */
  private async resync(r: Extract<S2C, { k: 'resync' }>): Promise<void> {
    this.debug.resyncs++;
    const now = Date.now();
    this.resyncTimes = [...this.resyncTimes.filter((at) => now - at < 3_600_000), now];
    if (this.resyncTimes.length === 3) {
      this.toast('The valley had to mend itself three times this hour. That is a bug; please tell us.');
    }
    const turns = [...r.log];
    const covered = turns[turns.length - 1]?.t ?? r.snapshot.t;
    if (r.nextTurn - 1 > covered) turns.push({ t: r.nextTurn - 1, cmds: [] });
    this.undo.clear();
    this.simEpoch++;
    try {
      const view = await this.host.init({ kind: 'snapshot', data: base64ToBytes(r.snapshot.data) }, turns);
      // While a showcase holds the Mirror, reloadMirror loads the mended valley when it ends.
      if (!this.heldTurns) this.mirror.load(view);
    } catch (err) {
      this.fail(`Could not mend the valley: ${err instanceof Error ? err.message : String(err)}`);
      return;
    }
    if (this.connection) this.connection.status.value = 'live';
  }

  private async welcome(w: Welcome): Promise<void> {
    this.valley.value = w.valley;
    this.roster.value = w.roster;
    // A reconnect re-welcomes a valley already on screen; keep it there while it catches up.
    if (this.phase.value !== 'ready') this.phase.value = 'loading';
    // Post init now, before any live turn: the worker handles messages in order.
    const source: InitSource = w.snapshot
      ? { kind: 'snapshot', data: base64ToBytes(w.snapshot.data) }
      : { kind: 'new', seed: w.valley.seed, settings: w.valley.settings };
    const turns = [...w.log];
    const covered = turns[turns.length - 1]?.t ?? w.snapshot?.t ?? 0;
    if (w.nextTurn - 1 > covered) turns.push({ t: w.nextTurn - 1, cmds: [] });
    this.simEpoch++;
    let view;
    try {
      view = await this.host.init(source, turns);
    } catch (err) {
      this.fail(`Could not load the valley: ${err instanceof Error ? err.message : String(err)}`);
      return;
    }
    // A reconnect while a showcase holds the Mirror (Measure this laptop) leaves it be; the
    // worker has the valley, and reloadMirror loads it when the run ends.
    const held = this.heldTurns !== null;
    if (!held) this.mirror.load(view);
    if (!this.renderer) this.mount();
    if (this.connection) this.connection.status.value = 'live';
    if (!held) {
      this.profileSynced = false;
      this.meetSeat();
    }
    const firstVisit = this.phase.value !== 'ready';
    this.phase.value = 'ready';
    if (firstVisit) void this.checkAway();
    if (firstVisit) this.checkNews();
    if (firstVisit) void loadSnapshots(this);
    updateRecent(this.target.valleyId, {
      name: w.valley.settings.townName,
      lastPlayed: Date.now(),
      pending: false,
      // Playtest item 13: the title list shows the valley's seed and rank.
      seed: w.valley.seed,
      ...(view.town?.rank && { rank: view.town.rank }),
    });
    this.rememberClock();
  }

  private mount(): void {
    if (!this.container) return;
    const renderer = new Renderer(this.container, this.mirror, initialQuality());
    renderer.setPen(loadSettings().inkLines);
    // Somebody plays here, so a pause is one.
    renderer.env.town.holds = true;
    this.renderer = renderer;
    // A new valley is first seen with what it is known for in the picture.
    if (this.mirror.settings.value.mode === 'standard' && this.mirror.tick.value < TICKS_PER_DAY)
      openOn(this);
    // Frame times from ordinary play go to the builders (Settings turns it off). A browser run
    // by a test harness (`?frames` keeps it on, for the e2e that checks it) sends none.
    const automated = navigator.webdriver === true && !new URLSearchParams(location.search).has('frames');
    if (!automated) {
      const sampler = new FrameSampler(
        (sample) => void reportStore(this.target).put({ kind: 'frames', ...sample }),
        () => {
          const m = perfMachine(renderer);
          return { build: m.build, gpu: m.gpu, pixelRatio: m.pixelRatio, screen: m.screen };
        },
        () => loadSettings().shareFrameTimes,
      );
      renderer.frameSink = (ms, state, quality) => sampler.frame(ms, state, quality);
      this.frameSampler = sampler;
    }
    const ctx: ToolContext = {
      mirror: this.mirror,
      render: renderer,
      camera: renderer.rig,
      seat: this.seat,
      submit: (cmd) => this.submit(cmd),
      stakes: (cmds) => this.stakes(cmds),
      submitSure: (cmd) => this.submitSure(cmd),
      ui: this.uiApi(),
    };
    setPingSender((x, z, kind) => this.sendPing(x, z, kind));
    // Leave a note, from the Alt+click menu (the Note tool's prompt and command).
    setNoteAsker(
      (x, z) =>
        void this.uiApi()
          .prompt('Pin a note', 'Windmill here? Keep the meadow?', MAX_NOTE_CHARS)
          .then((text) => {
            if (text && text.trim()) this.submit({ t: 'note.pin', x, z, text: text.trim() });
          }),
    );
    // Sound starts on the first gesture in the valley, never on the title screen.
    this.stopAudio = installAudio({
      mirror: this.mirror,
      look: () => this.renderer?.ears ?? null,
      strolling: () => (this.renderer?.strolling ?? 0) > 0.5,
    });
    this.tools = new ToolManager(ctx, renderer, renderer.canvas, {
      pointer: (p) => this.pointer(p),
      pointerLeave: () => this.pointerLeft(),
      globalKey: (e) => this.globalKey(e),
      undo: () => this.undoLast(),
    });
    // Fog steps back from whatever is being built.
    this.tools.active.subscribe((id) => this.renderer?.setWorking(id !== 'inspect'));
    // Photo mode tells the renderer when it starts and ends.
    this.ui.photo.subscribe((on) => photoApi(this)?.setPhoto?.(on));
    // The signs over buildings step back in photo mode (above) and in a tea break.
    this.ui.teaBreak.subscribe((on) => this.renderer?.setSignsQuiet('teaBreak', on));
    startTeaBreak(this); // V4C: tea-break mode; it stops itself when the renderer goes.
    startDuets(this);
    this.stopStroll = startStroll(this);
  }

  /** Send an emote over the existing emote message and show it here too. */
  sendEmote(id: string): void {
    this.showEmote(this.seat, id);
    const c = this.connection as unknown as { send?: (msg: { k: 'emote'; id: string }) => void };
    c?.send?.call(this.connection, { k: 'emote', id });
  }

  private emoteKey = 0;
  private showEmote(seat: number, id: string): void {
    audio().cue('emote');
    const key = this.emoteKey++;
    this.ui.emotes.value = [...this.ui.emotes.value.slice(-3), { key, seat, id }];
    setTimeout(() => {
      this.ui.emotes.value = this.ui.emotes.value.filter((e) => e.key !== key);
    }, 3200);
  }

  /** Show a ping here and send it to the partner over the existing ping message. */
  sendPing(x: number, z: number, kind: PingKind): void {
    this.renderer?.ping(this.seat, x + 0.5, z + 0.5, kind);
    audio().cue('ping');
    // RoomConnection has no ping sender yet (net/ is another cycle's), so reach the raw send.
    const c = this.connection as unknown as {
      send?: (msg: { k: 'ping'; x: number; z: number; kind: PingKind }) => void;
    };
    c?.send?.call(this.connection, { k: 'ping', x, z, kind });
  }

  /** What commands would cost the places that remember, asked of the sim only when they come near one. */
  stakes(cmds: Command[]): Promise<MemoriesAtStake[]> {
    return nearMemories(this.mirror, cmds) ? this.host.stake(this.seat, cmds) : Promise.resolve([]);
  }

  /** Every command passes here on its way out: one that would cost a place what happened there is asked about. */
  private readonly gate = new MemoryGate({
    mirror: this.mirror,
    stake: (cmds) => this.host.stake(this.seat, cmds),
    send: (cmd, record) => void this.submitSure(cmd, record),
  });

  /** Submits a command; undoable ones go on this seat's undo stack once the sim accepts them. */
  submit(cmd: Command, record = true): number {
    // While a plan is being sketched, building commands become blueprint instead.
    const sketched = sketchWith(this.ui.sketch.value, cmd);
    if (sketched) {
      this.ui.sketch.value = sketched;
      if (sketched.items.length === 1) this.toast(INPUT_COPY.sketched(1));
      return -1;
    }
    // While the Mirror holds a showcase (Measure this laptop), nothing it shows may reach the sim.
    if (!this.connection || this.heldTurns) return -1;
    const send = (sure: Command): void => void this.submitSure(sure, record);
    if (asksFirst(this.mirror, cmd, { stakes: (cmds) => this.stakes(cmds), send })) return -1;
    return this.gate.holds(cmd, record) ? -1 : this.submitSure(cmd, record);
  }

  /** Submits a command that nobody needs asking about, or that somebody has been asked about already. */
  submitSure(cmd: Command, record = true): number {
    if (!this.connection || this.heldTurns) return -1;
    this.debug.lastSubmitAt = Date.now();
    const before = record ? this.undo.prepare(cmd, this.mirror) : null;
    const seq = this.connection.submit(cmd);
    this.rememberSent(seq, cmd.t);
    const cue = cueForCommand(cmd.t);
    if (cue) audio().cue(cue);
    if (before) this.undo.submitted(seq, cmd, before, this.mirror.lastTurn.value);
    return seq;
  }

  /** The types of the last commands sent, by seq, so a refusal can be worded for what was refused. */
  private readonly sentTypes = new Map<number, Command['t']>();

  private rememberSent(seq: number, type: Command['t']): void {
    this.sentTypes.set(seq, type);
    // Refusals come back within a turn or two; a short memory is plenty.
    if (this.sentTypes.size > 64) this.sentTypes.delete(this.sentTypes.keys().next().value!);
  }

  /** Ctrl+Z: submits the inverse of this seat's latest accepted command (or takes back a sketched one). */
  undoLast(): void {
    const sketch = this.ui.sketch.value;
    if (sketch && sketch.items.length) {
      this.ui.sketch.value = { ...sketch, items: sketch.items.slice(0, -1) };
      this.toast(undoText.sketch);
      return;
    }
    const next = this.undo.peek();
    if (next && nearMemories(this.mirror, next.inverse)) void this.undoAsking(next);
    else this.undoNow((cmd) => this.submit(cmd, false));
  }

  /** Something may have happened since at what this would take away: it is asked about before it leaves the stack. */
  private async undoAsking(entry: UndoEntry): Promise<void> {
    const stake = await this.stakes(entry.inverse);
    const ask = stakeQuestion(stake, entry.inverse, true);
    if (stake.length > 0 && (await askRemoval(ask)) === null) return;
    if (this.undo.peek() === entry) this.undoNow((cmd) => this.submitSure(cmd, false));
  }

  private undoNow(send: (cmd: Command) => number): void {
    const out = this.undo.undo(this.mirror, send);
    this.toast(
      out.ok ? undoText.done(out.label) : out.reason === 'EMPTY' ? undoText.empty : rejectText(out.reason),
    );
  }

  /** On arrival: a letter when this seat was away for a day or more (docs/spec/16-coop.md). */
  private async checkAway(): Promise<void> {
    // The sim keeps what this seat saw when it last left; the letter is built from there.
    const letter = await this.host.inspect('away', this.seat);
    if (letter && 'days' in letter && letter.days >= 1 && this.mirror.tick.value >= TICKS_PER_DAY) {
      // The away letter waits in the pile; it opens when the player asks.
      this.ui.letter.value = letter;
      postQuietly(this.ui, 'away');
    }
  }

  /**
   * On arrival: what is new since this browser last played waits in the pile (ui/whatsNew.ts). A
   * browser that has played before (a valley last played over ten minutes ago) and never read a note
   * gets the newest; a new player gets none, and the newest counts as read. A test harness's browser
   * gets none unless the address asks (`?news`).
   */
  private checkNews(): void {
    if (this.ui.whatsNew.value) return;
    const harness = typeof navigator !== 'undefined' && navigator.webdriver === true;
    if (harness && !new URLSearchParams(location.search).has('news')) return;
    const seen = readSeen();
    const returning = listRecent().some((v) => Date.now() - v.lastPlayed > 10 * 60_000);
    const news = unreadNews(WHATS_NEW, seen, returning);
    if (news.length === 0) {
      if (seen === null) markNewsRead();
      return;
    }
    this.ui.whatsNew.value = news;
    postQuietly(this.ui, 'whats-new');
  }

  setSpeed(speed: Speed): void {
    if (speed > 0) this.lastSpeed = speed;
    this.submit({ t: 'time.setSpeed', speed });
    if (speed === 0) void this.uploadSnapshot();
  }

  /** My desired speed (what my speed buttons show as pressed). */
  myDesiredSpeed(): Speed {
    return this.mirror.seats.value.find((s) => s.seat === this.seat)?.desiredSpeed ?? 1;
  }

  togglePause(): void {
    const mine = this.myDesiredSpeed();
    this.setSpeed(mine > 0 ? 0 : this.lastSpeed);
  }

  /**
   * Starts in the lens this seat prefers, once (Tab swaps freely afterwards, and a line that drops
   * and comes back changes nothing), and brings its name and color in line with the saved profile.
   * A seat new to the valley only appears once the room's join turn has run, after the welcome, so
   * this waits for it.
   */
  private meetSeat(): void {
    if (this.profileSynced) return;
    const mine = this.mirror.seats.value.find((v) => v.seat === this.seat);
    if (!mine) return;
    this.profileSynced = true;
    if (!this.seatMet) this.ui.lens.value = mine.lens;
    this.seatMet = true;
    const update = profileUpdate(loadProfile(), mine);
    if (update) this.submit({ t: 'seat.setProfile', ...update, lens: mine.lens }, false);
  }

  /**
   * Playtest round six: buildings the Build menu has open. A building that opens (its chain's
   * last step built, a rank, an innovation) is announced once; the first look only takes stock.
   */
  private openBuildings: Set<string> | null = null;

  /**
   * The locked decor pieces this valley has opened (hearth.unlocked through the town view), null
   * until the town view first arrives. A piece opened since is a quiet line in the Hearth's news.
   */
  private openShelf: Set<string> | null = null;

  private checkShelf(): void {
    const town = this.mirror.town.value;
    if (this.mirror.settings.value.mode !== 'standard' || !town) return;
    const { open, fresh } = shelfNews(this.openShelf, town.unlocked ?? []);
    this.openShelf = open;
    if (!fresh.length) return;
    const letter = {
      key: this.nextLetter++,
      kind: 'shelf',
      text: INPUT_COPY.shelf(fresh.map((d) => d.name)),
      tick: this.mirror.tick.value,
      piece: fresh[0]!.id,
    };
    this.ui.letters.value = [...this.ui.letters.value.slice(-19), letter];
  }

  private checkUnlocks(): void {
    if (this.mirror.settings.value.mode !== 'standard') return;
    const open = new Set(
      // Each building is in one lens's picker; the news covers both.
      [
        ...buildingChoices('standard', 'ledger', false, mirrorEra(this.mirror)),
        ...buildingChoices('standard', 'hearth', false, mirrorEra(this.mirror)),
      ]
        .filter((d) => !buildingLock(this.mirror, d))
        .map((d) => d.id),
    );
    const before = this.openBuildings;
    this.openBuildings = open;
    if (!before) return;
    const fresh = [...open]
      .filter((id) => !before.has(id))
      .map((id) => content.buildingById.get(id)?.name ?? id);
    if (fresh.length) this.toast(INPUT_COPY.unlocked(fresh));
  }

  private afterUpdate(change: MirrorChange): void {
    const now = Date.now();
    if (change.seats) this.meetSeat();
    if (change.buildings || change.village || change.rankUp || change.full) this.checkUnlocks();
    this.checkShelf();
    for (const key of change.added) if (!this.debug.firstSeen.has(key)) this.debug.firstSeen.set(key, now);
    for (const r of change.rejections) {
      if (r.seat !== this.seat) continue;
      const type = this.sentTypes.get(r.seq);
      // A hand that was a tenth of a second late on a rope is told so by the rope.
      if (type === 'duet.act') continue;
      this.toast(
        this.undo.undoSeqs.has(r.seq) ? undoText.refused(r.reason, type) : rejectTextFor(type, r.reason),
      );
    }
    this.undo.observe(change, this.mirror);
    // A letter somebody signed is post; the rest are lines of news.
    for (const n of introduceCard(this, change.notices)) {
      if (n.kind === 'festival.planned') {
        const f = this.mirror.festival.value;
        if (f) this.toast(posterUpText(f, this.mirror.tick.value));
        continue;
      }
      // The festival's start joins the Hearth's news, with a pin on the site; so do a gathering's, the
      // town meeting's, and the bench two people asked it for.
      if (!NEWS_KINDS.has(n.kind) || (n.seat !== undefined && n.seat !== this.seat)) continue;
      const letter = { key: this.nextLetter++, kind: n.kind, text: n.text, tick: this.mirror.tick.value };
      this.ui.letters.value = [...this.ui.letters.value.slice(-19), n.at ? { ...letter, at: n.at } : letter];
    }
    // Weddings, births and the like join the Hearth's news; the rank-up gets its moment.
    for (const l of change.life) {
      const r = this.mirror.residents.get(l.residents[0] ?? 0);
      const home = r ? this.mirror.buildings.get(r.homeId) : undefined;
      const item = {
        key: this.nextLetter++,
        kind: `life-${l.kind}`,
        text: l.text,
        tick: this.mirror.tick.value,
      };
      this.ui.letters.value = [
        ...this.ui.letters.value.slice(-19),
        home ? { ...item, at: [home.x, home.z] as [number, number] } : item,
      ];
    }
    if (change.rankUp) {
      // The bell and the Charter's fanfare, then the card.
      announceRankUp(this, change.rankUp);
      updateRecent(this.target.valleyId, { rank: change.rankUp.rank });
    }
    seasonsAfterUpdate(this, change);
    stingersAfterUpdate(this, change);
    projectsAfterUpdate(this, change);
    if (change.told) overhear(this.mirror, change.told, (tile) => earshot(this, tile) !== null);
    eraAfterUpdate(this, change);
    showAfterUpdate(this, change);
    snapshotsAfterUpdate(this, change);
    const focus = this.ui.planFocus.value;
    if (focus !== null && change.village && this.mirror.plans.get(focus)?.status !== 'open') {
      this.ui.planFocus.value = null;
    }
    const sel = this.ui.selection.value;
    // A place that is gone clears its card too, so one of the same id cannot bring it back.
    if (sel && selectionGone(sel, this.mirror)) this.ui.selection.value = null;
    const following = this.ui.following.value;
    if (following !== null && change.residents && !this.mirror.residents.has(following)) {
      this.ui.following.value = null;
      this.render?.follow?.(null);
    }
    if (this.ui.customize.value !== null && !this.mirror.buildings.has(this.ui.customize.value)) {
      this.ui.customize.value = null;
    }
  }

  private onPresence(p: PresenceMsg): void {
    switch (p.k) {
      case 'presence': {
        const cursor = p.cursor
          ? { x: p.cursor[0], z: p.cursor[1], ...(p.tool ? { tool: p.tool } : {}) }
          : null;
        this.renderer?.setPresence(p.seat, cursor);
        // The renderer glides the cursor itself; the interface (minimap, top bar, the tool in hand)
        // only needs to hear when it reaches another tile, changes tool, or comes and goes.
        const was = this.ui.cursors.value.get(p.seat);
        const same =
          was && cursor
            ? Math.floor(was.x) === Math.floor(cursor.x) &&
              Math.floor(was.z) === Math.floor(cursor.z) &&
              was.tool === cursor.tool
            : !was && !cursor;
        if (same) break;
        const next = new Map(this.ui.cursors.value);
        if (cursor) next.set(p.seat, cursor);
        else next.delete(p.seat);
        this.ui.cursors.value = next;
        break;
      }
      case 'ping':
        this.renderer?.ping(p.seat, p.x, p.z, p.kind);
        audio().cue('ping');
        break;
      case 'roster':
        this.roster.value = p.roster;
        for (const r of p.roster) if (!r.connected) this.renderer?.setPresence(r.seat, null);
        if (p.roster.some((r) => !r.connected && this.ui.cursors.value.has(r.seat))) {
          const next = new Map(this.ui.cursors.value);
          for (const r of p.roster) if (!r.connected) next.delete(r.seat);
          this.ui.cursors.value = next;
        }
        break;
      case 'emote':
        this.showEmote(p.seat, p.id);
        break;
    }
  }

  /**
   * Sends the point under my cursor to the other seat (to a 32nd of a tile, so it glides there):
   * at most 10 times a second, only when it changes, and always the last position it came to rest
   * on. The other side plays these back smoothly (CursorTrack).
   */
  private pointer(p: PointerInfo): void {
    this.pointerAt = { x: p.clientX, y: p.clientY };
    this.hoverSpot.value = p.tile ? { x: p.tile.fx / TILE_FP, z: p.tile.fz / TILE_FP } : null;
    this.renderer?.setHover({ clientX: p.clientX, clientY: p.clientY });
    if (this.presence.away) clearTimeout(this.presence.away);
    this.presence.away = 0;
    if (!p.tile || !this.connection) return;
    const tool = this.tools?.active.value ?? 'inspect';
    const q = TILE_FP / PRESENCE_STEPS;
    const x = Math.round(p.tile.fx / q) / PRESENCE_STEPS;
    const z = Math.round(p.tile.fz / q) / PRESENCE_STEPS;
    this.queuePresence(`${x},${z},${tool}`);
  }

  /** What this seat has in hand when that is no tool on the ground (a card at the card table), or null. */
  private attending: string | null = null;

  /**
   * Tells the other seat what this one has its hands on away from the ground, in the tool's place, with
   * the cursor where it last was. Null when it is done there.
   */
  attend(what: string | null): void {
    if (what === this.attending) return;
    this.attending = what;
    if (what === null) return this.pointerLeft();
    if (this.presence.away) clearTimeout(this.presence.away);
    this.presence.away = 0;
    const look = this.renderer?.rig.look;
    const [x, z] = this.presence.key ? this.presence.key.split(',') : [look?.x ?? 0, look?.z ?? 0];
    this.queuePresence(`${x},${z},${what}`);
  }

  /** The pointer left the valley: after a moment, tell the other seat my cursor is away. */
  private pointerLeft(): void {
    this.hoverSpot.value = null;
    this.renderer?.setHover(null);
    if (this.presence.away || !this.connection || this.attending !== null) return;
    this.presence.away = setTimeout(() => {
      this.presence.away = 0;
      this.queuePresence('');
    }, AWAY_MS);
  }

  private queuePresence(key: string): void {
    if (key === this.presence.key) return;
    this.presence.key = key;
    const send = () => {
      this.presence.timer = 0;
      this.presence.sentAt = Date.now();
      if (!this.presence.key) {
        this.connection?.sendPresence({});
        return;
      }
      const [x, z, t] = this.presence.key.split(',');
      this.connection?.sendPresence({ cursor: [Number(x), Number(z)], tool: t ?? 'inspect' });
    };
    const wait = PRESENCE_MS - (Date.now() - this.presence.sentAt);
    if (wait <= 0) send();
    else if (!this.presence.timer) this.presence.timer = setTimeout(send, wait);
  }

  private globalKey(e: KeyboardEvent): boolean {
    switch (e.key) {
      case ' ':
        this.togglePause();
        return true;
      case '1':
      case '2':
      case '3':
        this.setSpeed(Number(e.key) as Speed);
        return true;
      case 'Tab':
        this.ui.lens.value = this.ui.lens.value === 'hearth' ? 'ledger' : 'hearth';
        return true;
      case 'v':
      case 'V':
        this.ui.emoteOpen.value = !this.ui.emoteOpen.value;
        return true;
      case 't':
      case 'T':
        return tableKey(this);
      case 'y':
      case 'Y':
        return walkKey(this);
      case '?':
        this.ui.helpOpen.value = !this.ui.helpOpen.value;
        return true;
      case 'F2':
        this.ui.photo.value = !this.ui.photo.value;
        return true;
      case 'F8':
        // A note to the builders, from either seat.
        this.ui.builderNoteOpen.value = !this.ui.builderNoteOpen.value;
        return true;
      case 'Escape':
        // The note slip is the newest thing up, so Esc closes it alone.
        if (this.ui.builderNoteOpen.value) {
          this.ui.builderNoteOpen.value = false;
          return true;
        }
        this.ui.helpOpen.value = false;
        this.ui.settingsOpen.value = false;
        this.ui.emoteOpen.value = false;
        // Esc closes the card on show (any of them), one at a time; the pile is left be.
        if (seasonsEscape(this.ui)) return true;
        // Esc steps back one thing at a time: an open book or the paint box first, then the tool.
        if (this.ui.panel.value || this.ui.customize.value !== null) {
          this.ui.panel.value = null;
          this.ui.customize.value = null;
          this.render?.highlight?.(null);
          return true;
        }
        this.tools?.select('inspect');
        this.ui.selection.value = null;
        return true;
      default: {
        const book = panels.find((p) => p.key && p.key === e.key.toLowerCase() && p.side === 'book');
        const mode = this.mirror.settings.value.mode;
        if (!book || (book.modes && !book.modes.includes(mode))) return false;
        if (book.lens && book.lens !== 'shared') this.ui.lens.value = book.lens;
        toggleBook(this, book.id);
        return true;
      }
    }
  }

  private async uploadSnapshot(): Promise<void> {
    const snap = await this.host.snapshot();
    const { year, season } = this.mirror.clock.value;
    const label = `Year ${year}, ${SEASON_NAMES[season]}`;
    this.connection?.sendSnapshot({ t: snap.t, simVersion: SIM_VERSION, data: snap.data, label });
  }

  /** Saves this valley as a .qoti file (a snapshot of the current turn). */
  async exportValley(): Promise<void> {
    const snap = await this.host.snapshot();
    const { year, season } = this.mirror.clock.value;
    downloadBytes(snap.data, valleyFileName(this.mirror.settings.value, year, SEASON_NAMES[season]));
  }

  /** Called with the new online valley once a solo valley has moved online. */
  onMove: ((target: SessionTarget) => void) | null = null;
  /** "Found a new valley" on the chapter card: back to the title screen with a fresh seed. */
  onNewValley: (() => void) | null = null;

  /**
   * Moves this solo valley online (a snapshot through the valley-file path) and hands the new
   * target to onMove, which opens it with the invite showing. Throws when the relay is unreachable.
   */
  async moveOnline(): Promise<void> {
    if (this.target.mode !== 'solo') return;
    const snap = await this.host.snapshot();
    const target = await moveValleyOnline(snap.data, this.target);
    // The same valley under a new id: what this seat has read here stays read there.
    carryChaptersSeen(this.target.valleyId, target.valleyId, this.seat, target.seat);
    carryErasSeen(this.target.valleyId, target.valleyId, this.seat, target.seat);
    this.onMove?.(target);
  }

  /**
   * Measure this laptop: live turns wait here instead of reaching the sim, while the Mirror
   * holds a showcase that the sim never sees. `reloadMirror` lets them through. A welcome or a
   * resync meanwhile is harmless: the worker skips turns it already has.
   */
  private heldTurns: Turn[] | null = null;
  /** Bumped whenever the worker starts over (a welcome or a resync), for `reloadMirror`. */
  private simEpoch = 0;

  holdTurns(): void {
    this.heldTurns ??= [];
  }

  /**
   * Puts the Mirror back exactly as the sim has it, as a resync does (a snapshot from the
   * worker, loaded fresh), then lets any held turns through to play out as usual. Turns wait while
   * the snapshot is taken, so none is lost between the snapshot and the reload.
   */
  async reloadMirror(): Promise<void> {
    this.holdTurns();
    let snap: { t: number; data: Uint8Array };
    for (;;) {
      const epoch = this.simEpoch;
      try {
        snap = await this.host.snapshot();
      } catch (err) {
        this.releaseTurns();
        throw err;
      }
      // A welcome or resync started the worker over meanwhile: snapshot again, after it.
      if (epoch === this.simEpoch) break;
    }
    const held = this.heldTurns ?? [];
    this.heldTurns = null;
    // Posted in order: the worker starts over from the snapshot, then plays the held turns live.
    const ready = this.host.init({ kind: 'snapshot', data: snap.data });
    if (held.length) this.host.turns(held);
    this.mirror.load(await ready);
  }

  private releaseTurns(): void {
    const held = this.heldTurns ?? [];
    this.heldTurns = null;
    if (held.length) this.host.turns(held);
  }

  /** Debug only (e2e): records door pairs in the sim, as if goods had moved. */
  seedThreadsForTest(pairs: [from: number, to: number | string, good: string, units: number][]): void {
    this.host.seedThreadsForTest(pairs);
  }

  /** Debug only (?debug): makes this seat's sim drift from the room's, for resync tests. */
  corruptForTest(): void {
    this.host.corruptForTest();
  }

  toast(text: string): void {
    const id = this.nextToast++;
    const { x, y } = this.pointerAt;
    this.ui.toasts.value = [...this.ui.toasts.value.slice(-3), { id, text, x, y }];
    setTimeout(() => {
      this.ui.toasts.value = this.ui.toasts.value.filter((t) => t.id !== id);
    }, 2800);
  }

  private uiApi(): UiApi {
    return {
      toast: (text) => this.toast(text),
      confirm: (text, ok, cancel) =>
        new Promise((resolve) => {
          this.ui.dialog.value = { kind: 'confirm', text, ok, cancel, resolve };
        }),
      prompt: (title, placeholder, max) =>
        new Promise((resolve) => {
          this.ui.dialog.value = { kind: 'prompt', title, placeholder, max, resolve };
        }),
      select: (selection: Selection | null) => {
        this.ui.selection.value = selection;
      },
      lens: () => this.ui.lens.value,
      customize: (id) => {
        this.ui.selection.value = { kind: 'building', id };
        this.ui.customize.value = id;
      },
      farm: () => this.ui.farm.value,
      setFarm: (id) => {
        this.ui.farm.value = id;
      },
      selection: () => this.ui.selection.value,
      openPanel: (id) => {
        this.ui.panel.value = id;
      },
      leave: () => this.tools?.select('inspect'),
      focusPlan: (id) => {
        this.ui.planFocus.value = id;
      },
      drafts: () => ({ festival: this.ui.festivalDraft, posture: this.ui.postureDraft }),
      districtBrush: this.ui.districtBrush,
      groupNext: (count, label) => this.undo.groupNext(count, label),
    };
  }

  private fail(message: string): void {
    this.error.value = message;
    this.phase.value = 'failed';
  }

  close(): void {
    this.frameSampler?.flush();
    removeEventListener('pagehide', this.onPageHide);
    document.removeEventListener('visibilitychange', this.onVisibility);
    if (this.phase.value === 'ready') this.rememberClock();
    if (this.presence.timer) clearTimeout(this.presence.timer);
    if (this.presence.away) clearTimeout(this.presence.away);
    this.connection?.close();
    this.tools?.dispose();
    setPingSender(null);
    setNoteAsker(null);
    this.stopStroll?.();
    this.stopStroll = null;
    this.stopAudio?.();
    this.renderer?.dispose();
    this.host.terminate();
  }
}
