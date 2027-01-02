// Panel registry: one line per panel, in alphabetical order by id. Side 'book' panels open from
// their lens's Books shelf, one at a time (books that are one idea share a door: ui/shelf.ts); 'overlay' panels draw over everything (the away letter);
// 'world' panels draw on the valley under every other panel (the blueprint layer).
import type { ValleyMode } from '@qoti/content';
import type { Lens } from '@qoti/sim';
import type { FunctionComponent } from 'preact';
import type { Session } from '../../app/session';
import { Blueprints } from '../Blueprints';
import { CallTags } from '../CallTags';
import { DuetPanel } from '../duet/Duet';
import { FirstVoice } from '../firstDays/FirstVoice';
import { GapTags } from '../GapTags';
import { HandPanel } from '../hand/CardTable';
import { MeetingPanel } from '../meeting/Meeting';
import { Overheard } from '../memories/Overheard';
import { Minimap } from '../Minimap';
import { Peek } from '../Peek';
import { RiddleMarks } from '../riddle/Marks';
import { RiddlePanel } from '../riddle/Board';
import { TableCard } from '../table/TableCard';
import { AchievementsPanel } from './Achievements';
import { AwayLetterPanel } from './AwayLetter';
import { BalancesPanel } from './Balances';
import { BusinessesPanel } from './Businesses';
import { ChapterPanel } from './Chapter';
import { CharterPanel } from './Charter';
import { ChroniclePanel } from './Chronicle';
import { CustomizePanel } from './Customize';
import { DistrictsPanel } from './Districts';
import { EditionPanel } from './Edition';
import { EraCardPanel } from './EraCard';
import { FestivalPanel, FestivalResultPanel } from './Festival';
import { FieldGuidePanel } from './FieldGuide';
import { GuidePanel } from './Guide';
import { InspectorPanel } from './Inspector';
import { LettersPanel } from './Letters';
import { MeasurePanel } from './Measure';
import { NotebookPanel } from './Notebook';
import { NotesPanel } from './Notes';
import { PatternBookPanel } from './PatternBook';
import { PeoplePanel } from './People';
import { PhotoStrip, TogetherNote } from './Photo';
import { PlansPanel } from './Plans';
import { ProjectDonePanel } from './ProjectDone';
import { ProjectsPanel } from './Projects';
import { PursePanel } from './Purse';
import { RaidPanel } from './Raid';
import { RankUpPanel } from './RankUp';
import { SeasonCardPanel } from './SeasonCard';
import { ShowResultsPanel } from './ShowResults';
import { StoryLetterPanel } from './StoryLetter';
import { StorybookPanel } from './Storybook';
import { TownBookPanel } from './TownBook';
import { TrialPanel } from './Trial';
import { TurnOutPanel } from './TurnOut';
import { WalkChip } from './WalkChip';
import { EveningWalk } from '../walk/EveningWalk';
import { WatchPanel } from './Watch';
import { WhatsNewPanel } from './WhatsNew';
import { WishesPanel } from './Wishes';

export interface PanelDef {
  id: string;
  side: 'left' | 'right' | 'book' | 'overlay' | 'world';
  component: FunctionComponent<{ session: Session }>;
  // Book panels get a toolbar button in their lens.
  /** 'shared' books show in both lenses. A book without a lens has no toolbar button. */
  lens?: Lens | 'shared';
  label?: string;
  icon?: string;
  /** Keyboard shortcut that opens and closes it. */
  key?: string;
  /** Valley modes that offer it (default both). */
  modes?: readonly ValleyMode[];
  /** Position among the lens's book buttons, lowest first. */
  order?: number;
  /** Centered and wider than the side column (the Pattern Book spread). */
  wide?: boolean;
  /** Opens from somewhere other than the toolbar (the top bar, a tool), so no button. */
  hidden?: boolean;
}

const STANDARD = ['standard'] as const;

// prettier-ignore
export const panels: readonly PanelDef[] = [
  { id: 'achievements', side: 'book', component: AchievementsPanel, lens: 'shared', label: 'Plaques', icon: 'achievements', modes: STANDARD, order: 40 },
  { id: 'away', side: 'overlay', component: AwayLetterPanel },
  { id: 'balances', side: 'book', component: BalancesPanel, lens: 'ledger', label: 'Balances', icon: 'chart', key: 'm', modes: STANDARD, order: 10 },
  { id: 'blueprints', side: 'world', component: Blueprints },
  { id: 'businesses', side: 'book', component: BusinessesPanel, lens: 'ledger', label: 'Businesses', icon: 'building', key: 'l', modes: STANDARD, order: 30 },
  { id: 'call-tags', side: 'world', component: CallTags },
  { id: 'chapter', side: 'overlay', component: ChapterPanel, modes: STANDARD },
  { id: 'charter', side: 'book', component: CharterPanel, lens: 'shared', label: 'Charter', icon: 'charter', key: 'h', modes: STANDARD, hidden: true },
  { id: 'chronicle', side: 'book', component: ChroniclePanel, lens: 'shared', label: 'Chronicle', icon: 'chronicle', key: 'c', modes: STANDARD, order: 22 },
  { id: 'customize', side: 'right', component: CustomizePanel },
  { id: 'districts', side: 'book', component: DistrictsPanel, lens: 'shared', label: 'Districts', icon: 'district', key: 'x', order: 24 },
  { id: 'duet', side: 'overlay', component: DuetPanel, modes: STANDARD },
  { id: 'edition', side: 'overlay', component: EditionPanel },
  { id: 'era', side: 'overlay', component: EraCardPanel, modes: STANDARD },
  { id: 'evening-walk', side: 'world', component: EveningWalk, modes: STANDARD },
  { id: 'festival', side: 'book', component: FestivalPanel, lens: 'hearth', label: 'Festival', icon: 'festival', modes: STANDARD, order: 15 },
  { id: 'festival-result', side: 'overlay', component: FestivalResultPanel },
  { id: 'field-guide', side: 'book', component: FieldGuidePanel, lens: 'shared', label: 'Field Guide', icon: 'fieldguide', modes: STANDARD, order: 25 },
  { id: 'first-voice', side: 'world', component: FirstVoice, modes: STANDARD },
  { id: 'gap-tags', side: 'world', component: GapTags },
  { id: 'guide', side: 'overlay', component: GuidePanel, modes: STANDARD },
  { id: 'hand', side: 'overlay', component: HandPanel, modes: STANDARD },
  { id: 'inspector', side: 'right', component: InspectorPanel },
  { id: 'letters', side: 'book', component: LettersPanel, lens: 'hearth', label: 'Letters', icon: 'letter', key: 'o', modes: STANDARD, order: 35 },
  { id: 'measure', side: 'overlay', component: MeasurePanel },
  { id: 'meeting', side: 'overlay', component: MeetingPanel, modes: STANDARD },
  { id: 'minimap', side: 'overlay', component: Minimap },
  { id: 'notebook', side: 'book', component: NotebookPanel, lens: 'ledger', label: 'Notebook', icon: 'notebook', key: 'n', modes: STANDARD, order: 60 },
  { id: 'notes', side: 'left', component: NotesPanel },
  { id: 'overheard', side: 'world', component: Overheard },
  { id: 'patterns', side: 'book', component: PatternBookPanel, lens: 'shared', label: 'Patterns', icon: 'patterns', key: 'b', modes: STANDARD, order: 20, wide: true },
  { id: 'peek', side: 'world', component: Peek },
  { id: 'people', side: 'book', component: PeoplePanel, lens: 'shared', label: 'Townsfolk', icon: 'people', key: 'k', modes: STANDARD, hidden: true },
  { id: 'photo', side: 'overlay', component: PhotoStrip },
  { id: 'plans', side: 'book', component: PlansPanel, lens: 'shared', label: 'Plans', icon: 'plan', hidden: true },
  { id: 'project-done', side: 'overlay', component: ProjectDonePanel, modes: STANDARD },
  { id: 'projects', side: 'book', component: ProjectsPanel, lens: 'shared', label: 'Projects', icon: 'project', modes: STANDARD, order: 23 },
  { id: 'purse', side: 'book', component: PursePanel, lens: 'ledger', label: 'Purse', icon: 'coin', key: 'p', modes: STANDARD, order: 20 },
  { id: 'raid', side: 'overlay', component: RaidPanel },
  { id: 'rankup', side: 'overlay', component: RankUpPanel },
  { id: 'riddle', side: 'overlay', component: RiddlePanel, modes: STANDARD },
  { id: 'riddle-marks', side: 'world', component: RiddleMarks },
  { id: 'season-card', side: 'overlay', component: SeasonCardPanel },
  { id: 'show-results', side: 'overlay', component: ShowResultsPanel },
  { id: 'story-letter', side: 'overlay', component: StoryLetterPanel },
  { id: 'storybook', side: 'book', component: StorybookPanel, lens: 'shared', label: 'Storybook', icon: 'storybook', modes: STANDARD, order: 30, wide: true },
  { id: 'table', side: 'overlay', component: TableCard, modes: STANDARD },
  { id: 'together', side: 'overlay', component: TogetherNote },
  { id: 'town-book', side: 'book', component: TownBookPanel, lens: 'shared', label: 'Town Book', icon: 'townbook', key: 'u', modes: STANDARD, order: 21, wide: true },
  { id: 'trial', side: 'book', component: TrialPanel, lens: 'shared', label: 'Trial', icon: 'trial', modes: STANDARD, hidden: true },
  { id: 'turn-out', side: 'book', component: TurnOutPanel, lens: 'shared', label: 'Turn-out', icon: 'project', modes: STANDARD, hidden: true },
  { id: 'walk', side: 'world', component: WalkChip },
  { id: 'watch', side: 'book', component: WatchPanel, lens: 'ledger', label: 'Watch', icon: 'watch', modes: STANDARD, order: 40 },
  { id: 'whats-new', side: 'overlay', component: WhatsNewPanel },
  { id: 'wishes', side: 'book', component: WishesPanel, lens: 'hearth', label: 'Wishes', icon: 'wishes', key: 'j', modes: STANDARD, order: 10 },
];

/** Book panels with a toolbar button for a lens in a valley mode, in toolbar order. */
export function booksFor(lens: Lens, mode: ValleyMode): PanelDef[] {
  return panels
    .filter((p) => p.side === 'book' && !p.hidden && (p.lens === lens || p.lens === 'shared'))
    .filter((p) => !p.modes || p.modes.includes(mode))
    .sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
}

/** Opens a book panel, or closes it when it is already open. */
export function toggleBook(session: Session, id: string): void {
  const ui = session.ui;
  ui.panel.value = ui.panel.value === id ? null : id;
  if (ui.panel.value !== 'wishes' && ui.wishFocus.value !== null) {
    ui.wishFocus.value = null;
    session.render?.highlight?.(null);
  }
}
