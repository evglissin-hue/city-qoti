// The town meeting (docs/spec/23-two-at-the-table.md, 5): the room at the hall. On its far wall a board
// with two petitions nailed to it, in two hands of handwriting; in front of you the table, your brief,
// two worn places before each sheet, and the hall's stamp standing over a page with a line left on it.
// Nobody here is asked to choose from a list: you put your hand down, and when yours lie together the
// stamp comes down on the spot. What a seat may know only of itself (its brief) is in both Mirrors and
// kept back here, since the two of you are friends.
import { signal } from '@preact/signals';
import { calendar, type Meeting, type MeetingView } from '@qoti/sim';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Session } from '../../app/session';
import { audio, SEAL_LANDS } from '../../audio/api';
import { ringChime } from '../../audio/bells';
import { lamplitHour } from '../cards';
import { Brief, PartnersBrief } from './Brief';
import {
  againWords,
  betweenWords,
  type Chair,
  chairs,
  countedWords,
  bookOpensAt,
  edgeWords,
  markStampSeen,
  sealedAt,
  sideWords,
  type SideWords,
  stampSeen,
  titleOf,
  untilWords,
} from './meetingState';
import { Hand, HandPlace, HallClock, Pegs, Stamp, Wax, Window } from './props';
import { Sheet } from './Sheet';
import './meeting.css';

const hex = (n: number): string => `#${(n & 0xffffff).toString(16).padStart(6, '0')}`;

/** Which petitioners a seat alone has heard out, by petition and season: kept while the page is open. */
const heardBy = signal<ReadonlyMap<string, readonly (0 | 1)[]>>(new Map());

export function MeetingPanel({ session }: { session: Session }) {
  const m = session.mirror;
  const view = m.meeting.value;
  const open = session.ui.panel.value === 'meeting';
  const sealed = sealedAt(session);
  const meeting = view?.now ?? sealed?.meeting ?? null;
  const bare = open && !meeting;
  useEffect(() => {
    // Nothing on the board this season: what this town has settled before is in the Town Book.
    if (bare) session.ui.panel.value = view && view.settled.length > 0 ? 'town-book' : null;
  }, [bare]);
  if (!open || !meeting) return null;
  return <Room session={session} view={view} meeting={meeting} sealed={sealed} />;
}

/**
 * How far a sealing has got: 0 the hands have met and the name is being written, 1 the stamp is down and
 * the one who asked has it, 2 the other paper has let go of a nail, 3 it has all been said.
 */
type Beat = 0 | 1 | 2 | 3;

/** When each beat comes, in milliseconds from the hands' meeting; the stylesheet's own beats keep to them. */
const STAMP_DOWN = 1560;
const PAPER_FALLS = 2700;
const ALL_SAID = 3700;

/**
 * What the table sounds like, a hand laid on it and the stamp, and how far the sealing has got, which each
 * screen watches once, the first time it is in the room after the hands met; from then on it is all said.
 */
function useTable(session: Session, meeting: Meeting, down: boolean): { falling: boolean; beat: Beat } {
  const hands = meeting.hands.length;
  const was = useRef(hands);
  const fresh = useRef(false);
  const [beat, setBeat] = useState<Beat>(down && stampSeen(session) ? 3 : 0);
  if (down && !stampSeen(session)) fresh.current = true;
  useEffect(() => {
    if (!down) {
      if (hands > was.current) audio().cue('hand');
      was.current = hands;
      return;
    }
    if (!fresh.current) return setBeat(3);
    audio().cue('hand');
    markStampSeen(session, meeting);
    const later = [
      setTimeout(() => audio().cue('seal'), STAMP_DOWN - SEAL_LANDS * 1000),
      setTimeout(() => setBeat(1), STAMP_DOWN),
      // And outside, the hall bell, whatever the town has settled about bells: this is when it matters.
      setTimeout(() => ringChime(), PAPER_FALLS - 500),
      setTimeout(() => setBeat(2), PAPER_FALLS),
      setTimeout(() => setBeat(3), ALL_SAID),
    ];
    return () => later.forEach(clearTimeout);
  }, [hands, down]);
  return { falling: down && fresh.current, beat };
}

/** The line at the table's edge between the hands' meeting and the stamp. */
function metWords(sealed: NonNullable<ReturnType<typeof sealedAt>>, name: string): string {
  if (sealed.row.lent) return `Your hand and ${sealed.row.lent.split(' ')[0]}'s, on ${name}.`;
  return sealed.row.seats.length > 1
    ? `Both hands on ${name}.`
    : `Your hand is on ${name}. That is that, then.`;
}

function Room({
  session,
  view,
  meeting,
  sealed,
}: {
  session: Session;
  view: MeetingView | null;
  meeting: Meeting;
  sealed: ReturnType<typeof sealedAt>;
}) {
  const m = session.mirror;
  const tick = m.tick.value;
  const cal = calendar(tick);
  const town = m.settings.value.townName;
  const seats = chairs(meeting, m.seats.value, session.seat);
  // The hands on the table, which may be one of the town's in the place of a partner long away.
  const sat = chairs(meeting, m.seats.value, session.seat, sealed?.row.lent);
  const alone = meeting.dealt.length === 0;
  const at = seats.findIndex((s) => s.mine);
  const me = seats[at];
  const words = meeting.sides.map((s) => sideWords(s, meeting.words, town)) as [SideWords, SideWords];
  const names: [string, string] = [words[0].name, words[1].name];
  const key = `${session.target.valleyId}.${meeting.season}`;
  const heard = heardBy.value.get(key) ?? [];
  const open = !!view?.open && !sealed;
  const ready = open && (!alone || heard.length === 2);
  const [lifted, setLifted] = useState<0 | 1 | null>(null);
  const down = sealed !== null;
  const { falling, beat } = useTable(session, meeting, down);
  useEffect(() => {
    if (down) setLifted(null);
  }, [down]);
  // The room stands in front of the whole valley, which need not be drawn behind it.
  useEffect(() => {
    session.render?.cover?.(true);
    return () => session.render?.cover?.(false);
  }, []);

  const lift = (side: 0 | 1) => {
    setLifted(lifted === side ? null : side);
    if (alone && !heard.includes(side)) heardBy.value = new Map(heardBy.value).set(key, [...heard, side]);
  };
  const lay = (side: 0 | 1) => {
    if (!ready || !me) return;
    void session.submit({ t: 'meeting.hand', side: me.hand === side ? null : side });
  };
  const leave = () => (session.ui.panel.value = null);
  const night = lamplitHour(cal.hour + cal.minute / 60);
  const sky = cal.hour >= 21 || cal.hour < 5 ? 'night' : cal.hour >= 18 || cal.hour < 7 ? 'dusk' : 'day';
  // Whichever side of the table the open brief stands on, the board slides away from it.
  const reading = lifted === null ? '' : (alone ? lifted === 1 : at > 0) ? 'reading-right' : 'reading-left';
  const letter = town.trim().charAt(0).toUpperCase() || 'Q';
  const edge = sealed
    ? beat === 0
      ? metWords(sealed, names[sealed.side])
      : `Settled. ${meeting.sides[sealed.side].name} asked for it, and it is how it is done in ${town} from now on.`
    : edgeWords({
        meeting,
        open,
        seats,
        names,
        tick,
        heard: heard.length === 2,
        lender: view?.lender?.name,
      });
  // The one who asked has it with the stamp; the other hears a beat later.
  const fateOf = (i: 0 | 1) =>
    !sealed || beat === 0 ? null : sealed.side === i ? 'won' : beat > 1 ? 'lost' : null;
  const posted = countedWords(meeting);
  const notes = [betweenWords(meeting), againWords(meeting)].filter((n) => n !== '');

  return (
    <div
      class={`meeting-room ${night ? 'by-lamp' : ''} ${falling ? 'sealing' : ''} ${down ? 'sealed' : ''} ${reading}`}
      role="dialog"
      aria-label="The town meeting"
      data-testid="meeting"
    >
      <div class="meeting-wall" aria-hidden="true">
        <Window sky={sky} season={cal.season} snow={m.weather.value?.today === 'snow'} />
        <div class="wall-right">
          <HallClock hour={cal.hour} minute={cal.minute} />
          <Pegs coats={sat.map((s) => ({ color: hex(s.color), here: s.here || s.mine }))} />
        </div>
      </div>

      <div class="meeting-board">
        <header class="board-plate">
          <h2>{titleOf(meeting, town)}</h2>
        </header>
        {([0, 1] as const).map((i) => (
          <Sheet
            key={i}
            session={session}
            side={meeting.sides[i]}
            words={words[i]}
            which={i}
            fate={fateOf(i)}
            letter={letter}
            argued={sealed ? null : (seats.find((s) => s.argues === i) ?? null)}
            sameHand={i === 1 && meeting.sides[0].temper === meeting.sides[1].temper}
          />
        ))}
        {notes.length > 0 && (
          <div class="board-notes">
            {notes.map((n) => (
              <p key={n} class="board-note">
                {n}
              </p>
            ))}
          </div>
        )}
      </div>

      <div class="meeting-table">
        <div class="table-top" aria-hidden="true" />
        {alone ? (
          ([0, 1] as const).map((i) => (
            <Brief
              key={i}
              place={i === 0 ? 'left' : 'right'}
              label={meeting.sides[i].name}
              forWhat={names[i]}
              from={meeting.sides[i].name}
              facts={meeting.sides[i].facts}
              foot={posted}
              ribbon={null}
              open={lifted === i}
              read={heard.includes(i)}
              onClick={() => lift(i)}
              solo
            />
          ))
        ) : (
          <>
            {me && me.argues !== null && (
              <Brief
                place={at > 0 ? 'right' : 'left'}
                label={me.name}
                forWhat={names[me.argues]}
                from={meeting.sides[me.argues].name}
                facts={meeting.sides[me.argues].facts}
                foot={posted}
                ribbon={hex(me.color)}
                open={lifted === me.argues}
                read
                onClick={() => lift(me.argues!)}
              />
            )}
            {seats
              .filter((s) => !s.mine)
              .slice(0, 1)
              .map((s) => (
                <PartnersBrief
                  key={s.seat}
                  place={at > 0 ? 'left' : 'right'}
                  name={s.name}
                  ribbon={hex(s.color)}
                  here={s.here}
                />
              ))}
          </>
        )}

        <div class="table-middle">
          {([0, 1] as const).map((i) => (
            <Place
              key={i}
              side={i}
              name={names[i]}
              seats={seats}
              ready={ready}
              mine={me?.hand === i}
              onClick={() => lay(i)}
            />
          ))}
          <div class="law" data-testid="meeting-law">
            <p class="law-head">It is the custom in {town}:</p>
            <p class={`law-line ${sealed ? 'written' : ''}`}>{sealed ? names[sealed.side] : ''}</p>
            {sealed && <Wax letter={letter} />}
          </div>
          <span class="puff" aria-hidden="true" />
          <div class="stamp" aria-hidden="true">
            <Stamp />
          </div>
          {sat.map((s, i) => (
            <Arm key={s.seat} seat={s} index={i} of={sat.length} />
          ))}
        </div>
      </div>

      <footer class="table-edge">
        <p class="edge-words" role="status" data-testid="meeting-edge">
          {edge}
          {!sealed && open && <span class="edge-until"> {untilWords(meeting, tick)}</span>}
        </p>
        {sealed && beat > 1 && (
          <button
            type="button"
            data-testid="meeting-book"
            onClick={() => {
              bookOpensAt.value = sealed.row.id;
              session.ui.panel.value = 'town-book';
            }}
          >
            Read it in the Town Book
          </button>
        )}
        <button
          type="button"
          class={sealed && beat > 1 ? 'primary' : ''}
          data-testid="meeting-leave"
          onClick={leave}
        >
          Leave the table
        </button>
      </footer>
    </div>
  );
}

/** The two worn places before a sheet, under its name on a small plate: one button, a hand's width deep. */
function Place({
  side,
  name,
  seats,
  ready,
  mine,
  onClick,
}: {
  side: 0 | 1;
  name: string;
  seats: readonly Chair[];
  ready: boolean;
  mine: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      class={`place place-${side}`}
      aria-pressed={mine}
      disabled={!ready}
      data-testid={`meeting-place-${side}`}
      title={ready ? (mine ? 'Take your hand back' : `Lay your hand on ${name}`) : undefined}
      onClick={onClick}
    >
      <span class="place-plate">{name}</span>
      <span class="place-hands">
        {seats.map((s, i) => (
          <HandPlace key={s.seat} left={i === 0 && seats.length > 1} />
        ))}
      </span>
    </button>
  );
}

/** Somebody's hand and arm: at the table's near edge, or laid on a place. */
function Arm({ seat, index, of }: { seat: Chair; index: number; of: number }) {
  const spread = (index - (of - 1) / 2) * 2;
  if (!seat.here && !seat.mine && seat.hand === null) return null;
  return (
    <div
      class={`arm ${seat.hand === null ? 'at-rest' : `on-${seat.hand}`}`}
      style={{ '--spread': spread }}
      data-testid={`meeting-hand-${seat.seat}`}
      data-side={seat.hand ?? ''}
    >
      <Hand left={index === 0 && of > 1} color={hex(seat.color)} />
      <span class="arm-name">{seat.mine ? 'You' : seat.name}</span>
    </div>
  );
}
