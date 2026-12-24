import type { Speed } from '@qoti/sim';
import type { Session } from '../app/session';
import { coinCount, coins, speedNote } from './format';
import { GoalPill, goalHover, useGoalLine } from './GoalPill';
import { Glyph } from './icons';
import { Clock } from './topbar/Clock';
import { TopMenu } from './topbar/Menu';
import { HearthStrip, LedgerStrip } from './topbar/Strips';
import { RANK_WORD } from './village';
import { barLadder, chipClass, ladderClass } from './topbar/ladder';
import { useEffect, useState } from 'preact/hooks';
import './topbar/topbar.css';
import { WalkOffer } from './walk/WalkDoor';

const SPEEDS: { speed: Speed; icon: string; title: string }[] = [
  { speed: 0, icon: 'pause', title: 'Pause (Space)' },
  { speed: 1, icon: 'play', title: 'Normal speed (1)' },
  { speed: 2, icon: 'fast', title: 'Double speed (2)' },
  { speed: 3, icon: 'faster', title: 'Triple speed (3)' },
];

/**
 * One calm row of enamel signs with the valley between them. The town, its coins, rank and goal; the
 * lens strip in the middle; the clock and speed; and one menu button that holds the rest (seats,
 * connection, invite, townsfolk, settings, help, leave). The clock is its own component so only it
 * re-renders each tick.
 */
export function TopBar({ session, onLeave }: { session: Session; onLeave: () => void }) {
  const m = session.mirror;
  const speed = m.clock.value.speed;
  const seats = m.seats.value;
  const settings = m.settings.value;
  const mine = session.myDesiredSpeed();
  const note = speedNote(seats, speed, session.seat, settings.togetherOnly);
  const standard = settings.mode === 'standard';
  const lens = session.ui.lens.value;
  // One row. The lens strip sits in the middle, composed; what is read least gives up its
  // words first as the bar narrows (topbar/ladder.ts).
  const width = useViewWidth();
  const ladder = `${ladderClass(barLadder(width, uiScale()))} ${chipClass(width, uiScale())}`.trim();

  return (
    <header class={`topbar one-row ${ladder}`}>
      <div class="bar-sign bar-name enamel">
        <div class="topbar-town" title={`${settings.townName}, in ${settings.valleyName}`}>
          <strong>{settings.townName}</strong>
          <span class="muted valley-name">{settings.valleyName}</span>
        </div>
        {standard && <TownStats session={session} />}
      </div>
      <div class={`topbar-middle ${standard ? 'bar-sign enamel' : ''}`}>
        {standard &&
          (lens === 'hearth' ? <HearthStrip session={session} /> : <LedgerStrip session={session} />)}
      </div>
      <div class="bar-sign bar-time enamel">
        <WalkOffer session={session} />
        <Clock session={session} />
        <div
          class="topbar-speed"
          role="group"
          aria-label="Game speed"
          title={`Game speed${note ? `. ${note}` : ''}`}
        >
          {SPEEDS.map((s) => (
            <button
              key={s.speed}
              type="button"
              class={`speed ${speed === s.speed ? 'effective' : ''} ${mine === s.speed ? 'mine' : ''}`}
              title={note ? `${s.title}. ${note}` : s.title}
              aria-label={s.title}
              data-testid={`speed-${s.speed}`}
              onClick={() => session.setSpeed(s.speed)}
            >
              <Glyph id={s.icon} />
            </button>
          ))}
          {/* The note rides in the group's tooltip; screen readers still get it. */}
          {note && (
            <span class="sr-only" data-testid="speed-note">
              {note}
            </span>
          )}
        </div>
      </div>
      <TopMenu session={session} onLeave={onLeave} />
    </header>
  );
}

/** Coins and the rank, and the sign of a Charter ready to be signed: standard valleys only. Lean times show gently. */
function TownStats({ session }: { session: Session }) {
  const m = session.mirror;
  const town = m.town.value;
  const budget = m.budget.value;
  const treasury = budget?.treasury ?? town?.treasury ?? 0;
  const lean = budget?.leanTimes ?? town?.leanTimes ?? false;
  const open = () => {
    session.ui.lens.value = 'ledger';
    // The Purse book replaces the old budget report.
    session.ui.panel.value = 'purse';
  };
  return (
    <div class="topbar-town-stats">
      <button
        type="button"
        class={`stat-chip coins ${lean ? 'lean' : ''}`}
        data-testid="treasury"
        title={
          lean
            ? `${coins(treasury)}. Lean times: new building waits until the books are back above zero.\nOpens the Purse.`
            : `${coins(treasury)} in the treasury.\nOpens the Purse.`
        }
        onClick={open}
      >
        <Glyph id="coin" />
        {coinCount(treasury)}
        {lean && <span class="lean-word">lean times</span>}
      </button>
      <RankChip session={session} />
      <GoalPill session={session} />
    </div>
  );
}

/**
 * The town's rank, and in its hover what the County asks next: the Charter's goals, or the trial that
 * seals it. Opens the Charter board, which has the trial and the chapters behind it.
 */
function RankChip({ session }: { session: Session }) {
  const m = session.mirror;
  const town = m.town.value;
  const c = m.charter.value;
  const rank = c?.rank ?? town?.rank;
  const line = useGoalLine(session);
  if (!rank) return null;
  const open = session.ui.panel.value === 'charter';
  return (
    <button
      type="button"
      class={`stat-chip rank ${open ? 'open' : ''}`}
      data-testid="rank"
      title={`${RANK_WORD[rank]}.${line ? `\n${goalHover(line, c?.callings)}` : ''}\nOpens the Charter board (H)`}
      onClick={() => (session.ui.panel.value = open ? null : 'charter')}
    >
      <Glyph id={line?.tone === 'trial' ? 'trial' : 'rank'} />
      <span class="rank-word">{RANK_WORD[rank]}</span>
    </button>
  );
}

/** The window's width, kept current on resize. */
function useViewWidth(): number {
  const read = () => (typeof window === 'undefined' ? 1366 : window.innerWidth);
  const [w, setW] = useState(read);
  useEffect(() => {
    const on = () => setW(read());
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return w;
}

/** The interface size (the `--ui-scale` the settings set on the page), 1 when unset. */
function uiScale(): number {
  if (typeof document === 'undefined') return 1;
  const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui-scale'));
  return Number.isFinite(v) && v > 0 ? v : 1;
}
