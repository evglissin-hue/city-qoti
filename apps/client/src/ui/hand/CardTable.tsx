// The card table (docs/spec/23-two-at-the-table.md, 6): the breakfast table on the first morning of a
// season, a checked cloth on it, whoever is across from you behind a fan of backs. Your cards are large and
// near; you lift one, and keep it, and the rest go over. All eight cards of a deal lie on it from first to
// last and only their poses change (poses.ts), so what the two of you do in whatever order is always the
// same few things: a card put by, two piles crossing, two cards turning over together. For the rest of the
// season the two of them lie here face up, each with its count beside it.
import { undertakingById } from '@qoti/content';
import {
  calendar,
  type CardFace,
  type DraftView,
  type HandView,
  type ResidentView,
  type SeasonHandView,
} from '@qoti/sim';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Session } from '../../app/session';
import { audio } from '../../audio/api';
import { lookInput } from '../../render/lookInput';
import { lamplit } from '../cards';
import { Portrait } from '../Portrait';
import { attention, liftedAt } from './attention';
import { CardBack, CardFront } from './Card';
import { Centerpiece } from './centerpiece';
import { Pip } from './pips';
import { draftPoses, drawerPose, keptPlaces, laidPose, type Pose, seasonPoses, type Stage } from './poses';
import { SeasonSlip } from './Slip';
import { halvesOf, sideOf, type Table, tableOf, toPass } from './tableState';
import {
  AWAY_MS,
  CARD_SIZE,
  hasSeenTurn,
  markSeenTurn,
  still,
  useShown,
  useMusing,
  useStage,
  useTableSounds,
} from './useTable';
import {
  doingWords,
  edgeWords,
  leadOf,
  nameOf,
  otherAt,
  type Other,
  pairingWords,
  ROUND_WORDS,
  seasonWords,
  untilWords,
} from './words';
import './hand.css';

const hex = (n: number): string => `#${(n & 0xffffff).toString(16).padStart(6, '0')}`;

export function HandPanel({ session }: { session: Session }) {
  const view = session.mirror.hand.value;
  const open = session.ui.panel.value === 'hand';
  const bare = open && !view?.draft && !view?.season;
  useEffect(() => {
    // Nothing lies on it: what the seasons were called is in the Chronicle.
    if (bare) session.ui.panel.value = view && view.past.length > 0 ? 'chronicle' : null;
  }, [bare]);
  if (!open || !view || bare) return null;
  return <CardTable session={session} view={view} />;
}

function CardTable({ session, view }: { session: Session; view: HandView }) {
  const m = session.mirror;
  const { shown, moving } = useShown(view);
  useTableSounds(shown);
  const [ref, stage] = useStage();
  const draft = shown.draft;
  const season = shown.season;
  const tick = m.tick.value;
  const cal = calendar(tick);
  const root = useRef<HTMLDivElement>(null);
  const leave = () => (session.ui.panel.value = null);
  // The table stands in front of the whole valley, which need not be drawn behind it.
  useEffect(() => {
    session.render?.cover?.(true);
    root.current?.focus({ preventScroll: true });
    return () => {
      session.render?.cover?.(false);
      session.attend?.(null);
    };
  }, []);

  return (
    <div
      ref={root}
      class={`hand-room cloth-${cal.season} ${lamplit(tick) ? 'by-lamp' : ''} ${stage.column ? 'broad' : ''}`}
      role="dialog"
      aria-label="The card table"
      data-testid="hand"
      data-round={draft?.round ?? 'laid'}
      tabIndex={-1}
      style={CARD_SIZE}
    >
      <div class="hand-cloth" aria-hidden="true">
        <Centerpiece season={cal.season} />
      </div>
      <div class="hand-stage" ref={ref}>
        {draft ? (
          <Draft session={session} draft={draft} moving={moving} stage={stage} onLeave={leave} />
        ) : (
          season && <Season session={session} season={season} stage={stage} onLeave={leave} />
        )}
      </div>
      <footer class="hand-edge">
        <p class="hand-edge-words" role="status" data-testid="hand-edge">
          {draft
            ? edgeWords(draft, session.seat, otherAt(draft, session.seat, m.seats.value), tick)
            : season && seasonWords(season, tick)}
          {draft && <span class="hand-edge-until"> {untilWords(draft, tick)}</span>}
        </p>
        {draft && <AskOver session={session} draft={draft} />}
        {!draft && view.past.length > 0 && (
          <button
            type="button"
            data-testid="hand-past"
            onClick={() => (session.ui.panel.value = 'chronicle')}
          >
            The seasons before
          </button>
        )}
        <button type="button" data-testid="hand-leave" onClick={leave}>
          Leave the table
        </button>
      </footer>
    </div>
  );
}

/** While the other founder is away: the town's own can be asked over now, rather than waited for. */
function AskOver({ session, draft }: { session: Session; draft: DraftView }) {
  const other = otherAt(draft, session.seat, session.mirror.seats.value);
  if (other.kind !== 'founder' || other.here || !draft.helper) return null;
  const name = draft.helper.name.split(' ')[0];
  return (
    <button
      type="button"
      data-testid="hand-sit"
      title={`${draft.helper.name} plays ${other.short}'s hand until ${other.short} is back at the table`}
      onClick={() => void session.submit({ t: 'hand.sit' })}
    >
      Ask {name} over
    </button>
  );
}

// --- The draft --------------------------------------------------------------------------------------

function Draft({
  session,
  draft,
  moving,
  stage,
  onLeave,
}: {
  session: Session;
  draft: DraftView;
  moving: boolean;
  stage: Stage;
  onLeave: () => void;
}) {
  const ui = session.ui;
  const seat = session.seat;
  const side = sideOf(draft.sits, seat);
  const plays = draft.sits.includes(seat);
  const other = otherAt(draft, seat, session.mirror.seats.value);
  const [lifted, setLifted] = useState<string | null>(null);
  // I have chosen, and have taken the rest up again to think about it.
  const [again, setAgain] = useState(false);
  // One I have kept already, held up to be read.
  const [reading, setReading] = useState<string | null>(null);
  const dealt = useFirstDeal(draft);

  const truth = tableOf(draft, seat);
  const there = draft.sits[side === 0 ? 1 : 0];
  // A founder's choosing is seen as it happens; the town's own have chosen already, and are seen to
  // think about it all the same.
  const musing = useMusing(draft, other, truth.theirs.hand.length, truth.mine.picked !== null);
  const theirLift =
    other.kind === 'founder'
      ? other.here && there !== undefined
        ? liftedAt(ui.cursors.value.get(there)?.tool)
        : null
      : musing;

  const table = {
    ...truth,
    ...(again && { mine: { ...truth.mine, picked: null } }),
    ...(musing !== undefined && { theirs: { ...truth.theirs, picked: null } }),
  };
  const chosen = again ? truth.mine.picked : null;
  const hand = table.mine.picked === null ? table.mine.hand : [];
  const laying = draft.round === 4;
  useEffect(() => {
    setLifted(null);
    setAgain(false);
    setReading(null);
  }, [draft.round, draft.season]);

  // What I have up is seen across the table.
  const up = lifted === null ? null : hand.indexOf(lifted);
  useEffect(() => {
    if (plays) session.attend?.(attention(up === null || up < 0 ? null : up));
  }, [up, plays]);

  const lift = (card: string | null) => {
    if (moving || card === lifted) return;
    if (card !== null) audio().cue('card-lift');
    setLifted(card);
  };
  const choose = (card: string) => {
    if (moving || !plays) return;
    setLifted(null);
    setAgain(false);
    if (card === truth.mine.picked) return;
    void session.submit(laying ? { t: 'hand.lay', card } : { t: 'hand.keep', card });
  };
  const press = (card: string) => (lifted === card ? choose(card) : lift(card));
  const rethink = () => {
    if (moving || truth.mine.picked === null) return;
    audio().cue('card-lift');
    setAgain(true);
  };

  useTableKeys(session, (key) => {
    const at = lifted === null ? -1 : hand.indexOf(lifted);
    if (key >= '1' && key <= '9') {
      const card = hand[Number(key) - 1];
      if (card) press(card);
      return true;
    }
    switch (key) {
      case 'ArrowLeft':
      case 'ArrowRight': {
        if (hand.length === 0) return true;
        const step = key === 'ArrowRight' ? 1 : -1;
        const next = at < 0 ? (step > 0 ? 0 : hand.length - 1) : (at + step + hand.length) % hand.length;
        lift(hand[next]!);
        return true;
      }
      case 'Enter':
        if (lifted === null) return false;
        choose(lifted);
        return true;
      case 'Backspace':
        rethink();
        return true;
      case 'Escape':
        if (lifted !== null) setLifted(null);
        else onLeave();
        return true;
      default:
        return false;
    }
  });

  const ids = useMemo(() => draft.faces.map((f) => f.card), [draft.faces]);
  const poses = draftPoses(table, ids, side, stage, {
    mine: lifted,
    theirs: theirLift ?? null,
    away: !other.here,
  });
  if (reading !== null) {
    const pose = poses.get(reading);
    if (pose?.at === 'kept') poses.set(reading, readingPose(pose, stage));
  }
  const passing = toPass(table.mine).length;
  return (
    <>
      <Across
        other={other}
        table={table}
        draft={draft}
        session={session}
        lifting={theirLift !== null && theirLift !== undefined}
      />
      {/* Once one is down there is nothing left to say about it. */}
      {(!laying || (table.mine.picked === null && table.theirs.picked === null)) && (
        <RoundSlip round={draft.round} x={laying ? stage.w / 2 : stage.handX} stage={stage} />
      )}
      {!laying &&
        keptPlaces(stage).map(
          (p, i) =>
            i >= table.mine.kept.length + (table.mine.picked === null ? 0 : 1) && (
              <span
                key={i}
                class="hand-place-kept"
                aria-hidden="true"
                style={{
                  left: `${p.x}px`,
                  top: `${p.y}px`,
                  width: `${stage.cw * p.size}px`,
                  height: `${stage.ch * p.size}px`,
                }}
              />
            ),
        )}
      {draft.faces.map((face) => {
        const pose = dealt ? poses.get(face.card)! : drawerPose(stage, face.card);
        const mine = pose.at === 'hand' && plays && !moving;
        const back =
          !again &&
          truth.mine.picked !== null &&
          (face.card === truth.mine.picked ||
            (laying ? pose.at === 'hand' : pose.at === 'pile' && truth.mine.hand.includes(face.card)));
        return (
          <TableCard
            key={face.card}
            face={face}
            pose={pose}
            lifted={lifted === face.card}
            chosen={chosen === face.card}
            remarked={
              pose.at === 'hand' && other.kind !== 'founder' && draft.helper?.about === face.card
                ? session.mirror.residents.get(draft.helper.id)
                : undefined
            }
            session={session}
            act={
              mine && !back
                ? lifted === face.card
                  ? laying
                    ? 'Lay it down'
                    : 'Keep it'
                  : 'Lift'
                : back && !moving
                  ? 'Think again'
                  : null
            }
            onPress={() => (back ? rethink() : press(face.card))}
            onReading={(on) => {
              if (pose.at !== 'kept') return;
              setReading((r) => (on ? face.card : r === face.card ? null : r));
            }}
          />
        );
      })}
      {passing > 0 && !laying && !moving && plays && (
        <button
          type="button"
          class="small-button hand-again"
          data-testid="hand-again"
          style={{
            left: `${stage.handX}px`,
            top: `${stage.far + (stage.h - stage.far) * 0.44 + stage.ch * stage.hand * 0.25 + stage.rem * 0.9}px`,
          }}
          onClick={rethink}
        >
          Take them up again
        </button>
      )}
    </>
  );
}

/** A card I kept already, held up large enough to read, clear of the table's edge. */
function readingPose(p: Pose, s: Stage): Pose {
  const size = Math.max(0.95, s.hand * 0.96);
  const [w, h] = [s.cw * size, s.ch * size];
  return {
    ...p,
    size,
    turn: 0,
    x: Math.min(p.x, s.w - w / 2 - 0.8 * s.rem),
    y: Math.max(h / 2 + 0.6 * s.rem, Math.min(p.y, s.h - h / 2 - 0.6 * s.rem)),
    over: 80,
  };
}

/** False for the first moment of a deal, while every card is still in the drawer: then they are dealt. */
function useFirstDeal(d: DraftView): boolean {
  const fresh =
    d.round === 1 && d.kept[0].length === 0 && d.picked.every((p, i) => p === null || d.sits[i] === -1);
  const [dealt, setDealt] = useState(!fresh || still());
  useEffect(() => {
    if (dealt) return;
    const t = setTimeout(() => setDealt(true), 60);
    return () => clearTimeout(t);
  }, []);
  return dealt;
}

/** The far side of the table: who is there, what they are up to, and what they have to say. */
function Across({
  other,
  table,
  draft,
  session,
  lifting,
}: {
  other: Other;
  table: Table;
  draft: DraftView;
  session: Session;
  lifting: boolean;
}) {
  const helper = draft.helper ? session.mirror.residents.get(draft.helper.id) : undefined;
  const says = other.kind === 'founder' ? undefined : draft.helper?.says;
  return (
    <div
      class="hand-across"
      data-testid="hand-across"
      style={other.color === undefined ? undefined : { '--seat': hex(other.color) }}
    >
      <span class="hand-across-who">
        <span
          class={`hand-across-face ${other.kind === 'founder' ? 'founder' : ''} ${other.here ? '' : 'away'}`}
        >
          {other.kind === 'founder' ? (
            <Mug letter={other.short.charAt(0)} />
          ) : (
            helper && <Portrait who={lookInput(session.mirror, helper)} mood={helper.moodBand} size={64} />
          )}
        </span>
        <span class="hand-across-plate">
          <b>{other.name}</b>
          <small data-testid="hand-doing">{doingWords(table, other, lifting)}</small>
        </span>
      </span>
      {says && (
        <p class="hand-across-says" key={says} data-testid="hand-says">
          {says}
        </p>
      )}
    </div>
  );
}

/** A founder's own mug, in their color, with their letter on it: it is steaming while they are here. */
function Mug({ letter }: { letter: string }) {
  return (
    <svg class="hand-mug pictogram" viewBox="0 0 64 64" aria-hidden="true">
      <path class="hand-mug-steam" d="M24 14c-3-3.5 3-6 0-10M35 14c-3-3.5 3-6 0-10" />
      <path class="cord-ink" d="M46 28c10-2 13 3 12 9s-6 9-13 8" />
      <path class="hand-mug-handle" d="M46 28c10-2 13 3 12 9s-6 9-13 8" />
      <path class="hand-mug-body" d="M12 20h36v26c0 7-6 10-18 10s-18-3-18-10z" />
      <path class="hand-mug-rim" d="M12 20c0-3 8-4.5 18-4.5S48 17 48 20s-8 4.5-18 4.5S12 23 12 20z" />
      <text x="30" y="46" text-anchor="middle">
        {letter.toUpperCase()}
      </text>
    </svg>
  );
}

function RoundSlip({ round, x, stage }: { round: DraftView['round']; x: number; stage: Stage }) {
  return (
    <p
      class="hand-round"
      style={{ left: `${x}px`, top: `${stage.far - stage.rem * 1.5}px` }}
      data-testid="hand-round"
    >
      {ROUND_WORDS[round]}
      <span class="hand-round-pips" aria-hidden="true">
        {[1, 2, 3, 4].map((n) => (
          <i key={n} class={n < round ? 'done' : n === round ? 'now' : ''} />
        ))}
      </span>
    </p>
  );
}

function TableCard({
  face,
  pose,
  lifted = false,
  chosen = false,
  remarked,
  session,
  act,
  onPress,
  onReading,
}: {
  face: CardFace;
  pose: Pose;
  lifted?: boolean;
  chosen?: boolean;
  /** Whoever passed it across with a word to say about it: their face is on its corner. */
  remarked?: ResidentView;
  session?: Session;
  /** What a click on it does, in a word, or null when it does nothing. */
  act: string | null;
  onPress?: () => void;
  onReading?: (on: boolean) => void;
}) {
  const name = nameOf(face.card);
  const readable = pose.up && (pose.at === 'hand' || pose.at === 'kept');
  return (
    <div
      class={`hand-card at-${pose.at} ${pose.up ? 'face-up' : 'face-down'} ${lifted ? 'lifted' : ''} ${act ? 'live' : ''}`}
      data-testid={`hand-card-${face.card}`}
      data-at={pose.at}
      style={{
        '--x': `${pose.x.toFixed(1)}px`,
        '--y': `${pose.y.toFixed(1)}px`,
        '--turn': `${pose.turn.toFixed(2)}deg`,
        '--size': pose.size.toFixed(4),
        '--wait': `${pose.nth * 55}ms`,
        zIndex: pose.over,
      }}
      {...(act
        ? {
            role: 'button',
            tabIndex: 0,
            'aria-pressed': lifted,
            'aria-label': `${pose.up ? name : 'The cards to go across'}. ${act}`,
          }
        : { 'aria-hidden': !pose.up })}
      onClick={act ? onPress : undefined}
      onKeyDown={(e) => {
        if (act && e.key === 'Enter' && e.target === e.currentTarget) {
          e.preventDefault();
          e.stopPropagation();
          onPress?.();
        }
      }}
      {...(readable && {
        onPointerEnter: () => onReading?.(true),
        onPointerLeave: () => onReading?.(false),
      })}
    >
      <div class="hand-turn">
        <CardFront face={face} />
        <CardBack />
      </div>
      {chosen && <span class="hand-ribbon">Put by</span>}
      {remarked && session && (
        <span class="hand-remarked" aria-hidden="true">
          <Portrait who={lookInput(session.mirror, remarked)} mood={remarked.moodBand} size={42} />
        </span>
      )}
      {lifted && act && (
        <span class="hand-keep" aria-hidden="true">
          {act}
        </span>
      )}
    </div>
  );
}

/** The table's own keys, ahead of the valley's (where 1 to 3 are the speeds). */
function useTableKeys(session: Session, on: (key: string) => boolean): void {
  const handler = useRef(on);
  handler.current = on;
  useEffect(() => {
    const listen = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const ui = session.ui;
      if (ui.helpOpen.value || ui.settingsOpen.value || ui.dialog.value || ui.builderNoteOpen.value) return;
      const target = e.target instanceof Element ? e.target : null;
      if (target?.closest('input, textarea, select, [contenteditable]')) return;
      // A button that has the keyboard answers Enter itself.
      if (e.key === 'Enter' && target?.closest('button')) return;
      if (!handler.current(e.key)) return;
      e.preventDefault();
      e.stopPropagation();
    };
    addEventListener('keydown', listen, true);
    return () => removeEventListener('keydown', listen, true);
  }, []);
}

// --- The season --------------------------------------------------------------------------------------

function Season({
  session,
  season,
  stage,
  onLeave,
}: {
  session: Session;
  season: SeasonHandView;
  stage: Stage;
  onLeave: () => void;
}) {
  // Face down until this seat has seen them turn, which it does once.
  const [turned, setTurned] = useState(() => hasSeenTurn(session, season.season) || still());
  const [fresh] = useState(!turned);
  useEffect(() => {
    if (turned) return;
    const t = setTimeout(() => {
      setTurned(true);
      markSeenTurn(session, season.season);
    }, 420);
    return () => clearTimeout(t);
  }, []);
  useTableKeys(session, (key) => {
    if (key !== 'Escape') return false;
    onLeave();
    return true;
  });
  const cards = season.cards.map((u) => u.card);
  const laid = seasonPoses(cards, stage);
  // They turn as they grow out of the places they were laid in.
  const poseOf = (i: number): Pose => (turned ? laid[i]!.pose : laidPose(stage, i === 0 ? 0 : 1, cards[i]!));
  const pairing = pairingWords(season.pairing);
  return (
    <>
      <SeasonName season={season} fresh={fresh} shown={turned} pairing={pairing} />
      {season.cards.map((u, i) => (
        <TableCard key={u.card} face={u} pose={poseOf(i)} act={null} />
      ))}
      {turned &&
        season.cards.map((u, i) => (
          <SeasonSlip
            key={u.card}
            session={session}
            season={season}
            u={u}
            box={laid[i]!.slip}
            fresh={fresh}
          />
        ))}
    </>
  );
}

/** What the season is called, in enamel over the two that made it: each gives its half. */
export function SeasonName({
  season,
  fresh,
  shown,
  pairing,
}: {
  season: SeasonHandView;
  fresh: boolean;
  shown: boolean;
  pairing: string | null;
}) {
  const halves = halvesOf(season, leadOf);
  const lane = (i: number) => undertakingById.get(season.cards[i]?.card ?? '')?.lane ?? 'both';
  return (
    <header class={`hand-title ${fresh ? 'fresh' : ''} ${shown ? 'shown' : ''}`}>
      <h2 class="hand-season-name" data-testid="hand-season-name">
        {halves ? (
          <>
            <span class={`half first lane-${lane(halves.first)}`}>{halves.lead}</span>{' '}
            <span class={`half second lane-${lane(1 - halves.first)}`}>{halves.tail}</span>
          </>
        ) : (
          season.name
        )}
      </h2>
      {pairing && season.pairing && (
        <p class="hand-pairing" data-testid="hand-pairing">
          <Pip suit={season.pairing as never} />
          {pairing}
        </p>
      )}
    </header>
  );
}

export { AWAY_MS };
