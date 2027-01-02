import { signal } from '@preact/signals';
import type {
  AwayLetter,
  EraView,
  EveningView,
  FestivalResultView,
  FinishedProjectView,
  GoodFamily,
  LetterView,
  Lens,
  PlanItem,
  RaidResultView,
  RankId,
  SeasonCardView,
  SeasonReportView,
  ShowResultView,
} from '@qoti/sim';
import type { Selection } from '../input/context';
import type { Voice } from './firstDays/FirstVoice';
import type { GuideQuiet } from './firstDays/quiet';
import type { NewsEntry } from './whatsNew';

export interface Toast {
  id: number;
  text: string;
  x: number;
  y: number;
}

export type Dialog =
  | { kind: 'confirm'; text: string; ok: string; cancel: string; resolve(v: boolean): void }
  | { kind: 'prompt'; title: string; placeholder: string; max: number; resolve(v: string | null): void };

/** A letter or notice from the valley (thank-you letters, farewells), kept for the feed. */
export interface Letter {
  key: number;
  kind: string;
  text: string;
  at?: [number, number];
  tick: number;
  /** A decor piece the line is about (a 'shelf' line picks it up in the Decor tool). */
  piece?: string;
}

/** The Purse book's three tabs. */
export type PurseTab = 'budget' | 'taxes' | 'loans';

/** The Balances book's two tabs. */
export type BalancesTab = 'trade' | 'families' | 'neighbors';

/** A plan being sketched: commands the tools would have sent, kept here until proposed. */
export interface Sketch {
  items: PlanItem[];
  /** A plan being added to (its items come first), or null for a new one. */
  basedOn: number | null;
}

/** The almanac page on the desk: the card that opens a season or the report closing it. */
export type Almanac =
  { kind: 'card'; view: SeasonCardView } | { kind: 'report'; view: SeasonReportView; page: 0 | 1 };

/** The festival planner's working copy. */
export interface FestivalDraft {
  site: { rect: [number, number, number, number] } | { pattern: string; anchor: number } | null;
  menu: [good: string, qty: number][];
  twist: string;
  music: 'none' | 'resident' | 'bandstand';
}

export function createUiState() {
  return {
    lens: signal<Lens>('hearth'),
    selection: signal<Selection | null>(null),
    toasts: signal<Toast[]>([]),
    dialog: signal<Dialog | null>(null),
    inviteOpen: signal(false),
    notesOpen: signal(true),
    helpOpen: signal(false),
    emoteOpen: signal(false),
    /** Recent emotes from either seat, shown as small bubbles. */
    emotes: signal<{ key: number; seat: number; id: string }[]>([]),
    /** Partner cursors in world tiles, by seat, for name labels and off-screen arrows. */
    cursors: signal<Map<number, { x: number; z: number; tool?: string }>>(new Map()),
    settingsOpen: signal(false),
    /** The slip for a note to the builders (F8, or the menu). */
    builderNoteOpen: signal(false),
    /** The open book panel (wishes, patterns, chronicle, achievements, reports); one at a time. */
    panel: signal<string | null>(null),
    /** The Pattern Book page on display (a pattern id), or null for the contents. */
    bookPage: signal<string | null>(null),
    /** Building being customized. */
    customize: signal<number | null>(null),
    /** The grain farm whose fields the field tool paints. */
    farm: signal<number | null>(null),
    /** What the district brush paints: a district id, a new district or the eraser. */
    districtBrush: signal<number | 'new' | 'erase'>('new'),
    /** Overlay shown by the lens toolbar toggles. */
    overlay: signal<string | null>(null),
    /** Resident the camera follows. */
    following: signal<number | null>(null),
    /** Wish whose target area is highlighted. */
    wishFocus: signal<number | null>(null),
    /** The while-you-were-away letter, while it is open. */
    letter: signal<AwayLetter | null>(null),
    /** Letters and notices that arrived this visit, newest last. */
    letters: signal<Letter[]>([]),
    /** Alert keys the player waved away. */
    dismissed: signal<ReadonlySet<string>>(new Set()),
    /** The card on the table lies back up: the feed is on its back (ui/table/TableCard.tsx). */
    tableBack: signal(false),
    /** The card on its way over: the face in view turning away, then the other one coming round. */
    tableTurning: signal<'out' | 'in' | null>(null),
    /** The line of the card the player last took up (`lineId`), until its book or tool is put away. */
    tableInHand: signal<string | null>(null),
    /** The card folded down to its marks by this player, or null to go by the room there is. */
    tableFolded: signal<boolean | null>(null),
    /** The first days have nothing to ask just now, and the day's card lies there meanwhile (ui/firstDays/quiet.ts). */
    guideQuiet: signal<GuideQuiet | null>(null),
    /** The whole list of the first days is open (ui/firstDays/StepCard.tsx). */
    guideList: signal(false),
    /** What one of the founding family has to say just now, over their own head (ui/firstDays/FirstVoice.tsx). */
    voice: signal<Voice | null>(null),
    /** The good whose price history the Balances book draws large. */
    marketGood: signal<string | null>(null),
    balancesTab: signal<BalancesTab>('trade'),
    purseTab: signal<PurseTab>('budget'),
    /** The family whose row the Balances book holds open (the top bar's chips set it). */
    balancesFamily: signal<GoodFamily | null>(null),
    /** The story letter on the desk, while it is open. */
    storyLetter: signal<LetterView | null>(null),
    /** Letters with no story behind them that wait on the table, oldest first (something new introducing itself). */
    postLetters: signal<readonly LetterView[]>([]),
    /** What is new since this browser last played (ui/whatsNew.ts), while it waits or is open. */
    whatsNew: signal<readonly NewsEntry[] | null>(null),
    /** Story letters already opened this visit (arc and step), so the feed stops waving them. */
    lettersRead: signal<ReadonlySet<string>>(new Set()),
    /** The plan being sketched (tools add to it instead of building), or null. */
    sketch: signal<Sketch | null>(null),
    /** The plan whose blueprint is drawn on the valley. */
    planFocus: signal<number | null>(null),
    /** The plans the blueprint layer draws: 'focus' (one), 'open' (every open plan) or none. */
    blueprints: signal<'focus' | 'open'>('focus'),
    /** The request form in the feed, while it is open. */
    asking: signal(false),
    requestsOpen: signal(true),
    minimapOpen: signal(true),
    /** The finish card of a Village project, while it is open. */
    projectCard: signal<FinishedProjectView | null>(null),
    /** The rank-up moment, while it is on screen. */
    rankUp: signal<{ rank: RankId; text: string } | null>(null),
    /** A chapter card (the Village's, the Town's), while it is open. */
    chapter: signal(false),
    /** The chapter the card shows: the Charter whose seal closed it. */
    chapterOf: signal('village'),
    /** The era moment's title card ("The Age of Steam"), while it is on screen. */
    eraCard: signal<EraView | null>(null),
    /** The season card or the season report on the desk, while it is open. */
    almanac: signal<Almanac | null>(null),
    /** The raid's result card, while it is open. */
    raidCard: signal<RaidResultView | null>(null),
    /** The festival's result card, while it is open. */
    festivalCard: signal<FestivalResultView | null>(null),
    /** The County Show's results card, while it is open. */
    showCard: signal<ShowResultView | null>(null),
    /** The evening edition card, while it is open. */
    edition: signal<EveningView | null>(null),
    /**
     * Post that arrived by itself and waits in the corner pile, by card panel id. A piece is
     * quiet while the card's current piece is the one marked here (ui/cards.ts).
     */
    quiet: signal<ReadonlyMap<string, unknown>>(new Map()),
    /** Season pages behind the one on the desk; each goes back to the pile in turn. */
    almanacQueue: signal<Almanac[]>([]),
    /** A quiet note while a together moment is on, or null. */
    together: signal<string | null>(null),
    /** Photo mode: the interface hidden, the camera free. */
    photo: signal(false),
    /** Field Guide page on display (a species id), or null for the contents. */
    guidePage: signal<string | null>(null),
    /** The festival planner's draft until it is sent. */
    festivalDraft: signal<FestivalDraft | null>(null),
    /** The Watch's guard points while they are being placed, before they are sent. */
    postureDraft: signal<[number, number][] | null>(null),
    /** Chronicle snapshots this device has fetched or taken: entry id to an object URL. */
    snapshots: signal<ReadonlyMap<number, string>>(new Map()),
    /** A tea break is under way (the camera wanders); the interface may step back while it is. */
    teaBreak: signal(false),
  };
}

export type UiState = ReturnType<typeof createUiState>;
