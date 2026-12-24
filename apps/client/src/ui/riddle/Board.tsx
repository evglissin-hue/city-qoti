// The riddle's board (docs/spec/23-two-at-the-table.md, 4): a cork board stood on the table, with what is
// asked in town on a card at the top, the six people it could have been on the middle of it, your half of
// the clues pinned down one side and your partner's, turned face down, on the other. The faces take
// pencil, yours and theirs. When somebody is named their page lies over all of it, with two places at its
// foot for your hands: tell the town, or keep it between you.
import {
  calendar,
  DAYS_PER_SEASON,
  doorTile,
  MAP_SIZE,
  type ResidentView,
  type Riddle,
  type RiddleClue,
  type RiddleView,
} from '@qoti/sim';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Session } from '../../app/session';
import { audio } from '../../audio/api';
import { lookInput } from '../../render/lookInput';
import { lamplitHour } from '../cards';
import { placeName } from '../format';
import { Hand, HandPlace } from '../meeting/props';
import { Portrait } from '../Portrait';
import {
  askedToday,
  daysLeft,
  isDealt,
  liveRiddle,
  markEndSeen,
  myHalves,
  onMyOwn,
  readable,
  titleOf,
  today,
  unfound,
} from './riddleState';
import './riddle.css';

const hex = (n: number): string => `#${(n & 0xffffff).toString(16).padStart(6, '0')}`;

export function RiddlePanel({ session }: { session: Session }) {
  const open = session.ui.panel.value === 'riddle';
  const view = session.mirror.riddle.value;
  const riddle = liveRiddle(session);
  useEffect(() => {
    if (open && !riddle) session.ui.panel.value = null;
  }, [open, !riddle]);
  if (!open || !riddle || !view) return null;
  return <Board session={session} view={view} riddle={riddle} />;
}

/** "at the bakery, on Mill Lane": where somebody is to be found, as the board knows it. */
export function whereabouts(session: Session, r: ResidentView): string {
  const m = session.mirror;
  const job = r.jobId ? m.buildings.get(r.jobId) : undefined;
  const home = m.buildings.get(r.homeId);
  const parts: string[] = [];
  if (job) {
    const sign = job.custom?.sign;
    parts.push(typeof sign === 'string' && sign ? sign : `the ${placeName(job).toLowerCase()}`);
  } else if (r.stage === 'elder') parts.push('an elder');
  if (home) {
    const door = doorTile(home as never);
    const names = new Set<string>();
    for (const t of [door, door + 1, door - 1, door + MAP_SIZE, door - MAP_SIZE]) {
      const s = m.streetAt(t);
      if (s) names.add(s.name);
    }
    if (names.size > 0) parts.push([...names][0]!);
  }
  return parts.join(', ');
}

function Board({ session, view, riddle }: { session: Session; view: RiddleView; riddle: Riddle }) {
  const m = session.mirror;
  void m.streetsRevision.value;
  void m.hamletRevision.value;
  const [picked, setPicked] = useState<number | null>(null);
  const day = today(session);
  const cal = calendar(m.tick.value);
  const night = lamplitHour(cal.hour + cal.minute / 60);
  const seats = m.seats.value;
  const me = seats.find((s) => s.seat === session.seat);
  const them = seats.find((s) => s.seat !== session.seat);
  const lone = onMyOwn(session);
  const mine = readable(session, riddle);
  const halves = myHalves(session, riddle);
  const theirs = riddle.clues.filter((c) => !halves.includes(c.half) && isDealt(c, day));
  const found = riddle.clues.filter((c) => c.found);
  const over = riddle.stage !== 'open';
  // The board stands in front of the whole valley, which need not be drawn behind it.
  useEffect(() => {
    session.render?.cover?.(true);
    return () => session.render?.cover?.(false);
  }, []);
  useEffect(() => {
    if (over) markEndSeen(session, riddle);
  }, [riddle.stage]);
  const leave = () => (session.ui.panel.value = null);
  const person = picked !== null ? m.residents.get(picked) : undefined;
  const cross = (id: number) => {
    const on = !riddle.crossed.some(([s, who]) => s === session.seat && who === id);
    audio().cue('pencil');
    void session.submit({ t: 'riddle.cross', who: id, on });
  };
  const ask = (id: number) => void session.submit({ t: 'riddle.name', who: id });
  const go = (id: number) => {
    const r = m.residents.get(id);
    const home = r ? m.buildings.get(r.homeId) : undefined;
    session.ui.panel.value = null;
    session.ui.selection.value = { kind: 'resident', id };
    if (home) session.render?.focus(home.x, home.z);
  };
  const byHalf = (half: 'numbers' | 'sights') => mine.filter((c) => c.half === half);
  const showsBoth = halves.length > 1 || lone;
  return (
    <div
      class={`riddle-desk ${night ? 'by-lamp' : ''}`}
      role="dialog"
      aria-label={titleOf(view)}
      data-testid="riddle"
    >
      <div class="cork" aria-hidden={over ? 'true' : undefined}>
        <Grain />
        <Strings faces={riddle.suspects.length} />
        <header class="cork-card" data-testid="riddle-question">
          <i class="board-pin gold" />
          <h2>{titleOf(view)}</h2>
          <p>{view.question}</p>
          <i class="board-pin red knot" />
        </header>

        <section class="cork-side left" aria-label={showsBoth ? 'From the books' : 'What you have'}>
          {(showsBoth ? byHalf('numbers') : mine).map((c, i) => (
            <Note key={c.id} clue={c} at={i} />
          ))}
          {!showsBoth && <Unfound n={unfound(session, riddle).length} />}
          {showsBoth && halves.includes('numbers') && (
            <Unfound n={unfound(session, riddle).filter((c) => c.half === 'numbers').length} />
          )}
        </section>

        <section class="cork-faces" aria-label="Who it could have been">
          {riddle.suspects.map((id) => {
            const r = m.residents.get(id);
            if (!r) return null;
            const asked = riddle.asked.find((a) => a.who === id);
            const crossed = riddle.crossed.filter(([, who]) => who === id).map(([seat]) => seat);
            const named = over && id === riddle.culprit;
            return (
              <button
                key={id}
                type="button"
                class={`face ${picked === id ? 'picked' : ''} ${asked && !named ? 'asked' : ''} ${named ? 'named' : ''}`}
                aria-pressed={picked === id}
                data-testid={`riddle-face-${id}`}
                onClick={() => setPicked(picked === id ? null : id)}
              >
                <i class={`board-pin ${named ? 'red' : 'slate'}`} />
                <Portrait who={lookInput(m, r)} size={76} />
                <span class="face-name">{r.given}</span>
                <span class="face-where">{whereabouts(session, r)}</span>
                {crossed.map((seat) => (
                  <Pencil
                    key={seat}
                    color={hex(seats.find((s) => s.seat === seat)?.color ?? 0x5e5267)}
                    flip={seat === 1}
                  />
                ))}
                {asked && !named && <span class="face-not">Not {r.given}</span>}
              </button>
            );
          })}
        </section>

        <section class="cork-side right" aria-label={showsBoth ? 'From about town' : 'What they have'}>
          {showsBoth ? (
            <>
              {byHalf('sights').map((c, i) => (
                <Note key={c.id} clue={c} at={i} />
              ))}
              {halves.includes('sights') && (
                <Unfound n={unfound(session, riddle).filter((c) => c.half === 'sights').length} />
              )}
            </>
          ) : (
            them && (
              <Stack
                name={them.name}
                color={hex(them.color)}
                have={theirs.filter((c) => c.found).length}
                left={theirs.filter((c) => !c.found).length}
              />
            )
          )}
        </section>

        <Said session={session} riddle={riddle} picked={picked} />
      </div>

      {over && view.page && <Page session={session} view={view} riddle={riddle} />}
      {riddle.stage === 'stopped' && (
        <div class="page-sheet stopped" data-testid="riddle-stopped">
          <h2>{titleOf(view)}</h2>
          <p>{view.end}</p>
        </div>
      )}

      <footer class="desk-edge">
        <p class="edge-words" role="status" data-testid="riddle-edge">
          {edgeWords({
            session,
            riddle,
            found: found.length,
            mineLeft: unfound(session, riddle).length,
            person: person?.given,
            me: me?.name,
            them: them?.name,
          })}
        </p>
        {person && riddle.stage === 'open' && (
          <>
            <button type="button" data-testid="riddle-go" onClick={() => go(person.id)}>
              Go and see {person.given}
            </button>
            <button type="button" data-testid="riddle-cross" onClick={() => cross(person.id)}>
              {riddle.crossed.some(([s, who]) => s === session.seat && who === person.id)
                ? 'Rub the cross out'
                : 'Cross out in pencil'}
            </button>
            <button
              type="button"
              class="primary"
              data-testid="riddle-ask"
              disabled={askedToday(session, riddle) || riddle.asked.some((a) => a.who === person.id)}
              title={askedToday(session, riddle) ? 'One a day. Somebody has been asked already.' : undefined}
              onClick={() => ask(person.id)}
            >
              Ask {person.given}
            </button>
          </>
        )}
        <button type="button" data-testid="riddle-leave" onClick={leave}>
          Leave it standing
        </button>
      </footer>
    </div>
  );
}

function edgeWords(q: {
  session: Session;
  riddle: Riddle;
  found: number;
  mineLeft: number;
  person?: string;
  me?: string;
  them?: string;
}): string {
  const { riddle, session } = q;
  if (riddle.stage === 'stopped') return 'It has stopped. It is still not clear whether that is better.';
  if (riddle.stage === 'settled')
    return riddle.answer === 'tell'
      ? 'The whole town knows. They are being very kind about it.'
      : 'Nobody else knows.';
  if (riddle.stage === 'named') return 'It is yours to say, or not to say.';
  if (q.person) {
    if (askedToday(session, riddle))
      return 'Somebody has been asked already today. One a day, or it is an interrogation.';
    return `If you ask ${q.person} and it was ${q.person}, ${q.person} will tell you. If it was not, ${q.person} will tell you that.`;
  }
  const left = daysLeft(session, riddle);
  const last = left <= 0 ? ' It stops tonight.' : left === 1 ? ' It stops tomorrow.' : '';
  if (q.found === 0)
    return `Six people it could have been, and nothing on the board yet. It is all still out there.${last}`;
  if (q.mineLeft > 0)
    return `There is something of yours still to be found, out there or in the books.${last}`;
  return `One of the six. You can ask one of them a day.${last}`;
}

/**
 * What everybody asked so far has said, in the order they were asked, hung along the bottom: each is a clue
 * too, so it stays in sight for as long as the board stands.
 */
function Said({ session, riddle, picked }: { session: Session; riddle: Riddle; picked: number | null }) {
  const said = riddle.asked.filter((a) => a.says);
  if (said.length === 0) return null;
  const now = today(session);
  const when = (day: number): string =>
    day === now ? 'today' : day === now - 1 ? 'yesterday' : `day ${(day % DAYS_PER_SEASON) + 1}`;
  return (
    <section
      class={`cork-said ${said.length > 3 ? 'many' : ''}`}
      aria-label="What they said"
      data-testid="riddle-said"
    >
      {said.map((a) => {
        const who = session.mirror.residents.get(a.who);
        return (
          <blockquote
            key={a.who}
            class={`said ${picked === a.who ? 'picked' : ''}`}
            style={{ '--tilt': `${(((a.who * 29) % 5) - 2) * 0.35}deg` }}
          >
            <i class="board-pin slate" />
            <p>{a.says}</p>
            <cite>
              {who ? who.given : 'Somebody'}, <span>{when(a.day)}</span>
            </cite>
          </blockquote>
        );
      })}
    </section>
  );
}

/** A clue as it was pinned up: ruled paper for the books, whatever was in a pocket for the rest. */
function Note({ clue, at }: { clue: RiddleClue; at: number }) {
  const tilt = useMemo(() => ((clue.id * 37) % 5) - 2, [clue.id]);
  return (
    <article
      class={`note ${clue.half}`}
      style={{ '--tilt': `${tilt * 0.7}deg`, '--at': at }}
      data-testid={`riddle-note-${clue.id}`}
    >
      <i class={`board-pin ${clue.half === 'numbers' ? 'teal' : 'red'}`} />
      <p>{clue.text}</p>
      {clue.found?.by && <span class="note-by">brought in by {clue.found.by}</span>}
    </article>
  );
}

function Unfound({ n }: { n: number }) {
  if (n <= 0) return null;
  return (
    <p class="note-gap">
      {n === 1 ? 'And something still to be found.' : `And ${n} things still to be found.`}
    </p>
  );
}

/** The other seat's half: a pile of notes turned face down, with their name on it and how many there are. */
function Stack({ name, color, have, left }: { name: string; color: string; have: number; left: number }) {
  const shown = Math.min(4, have);
  return (
    <div class="stack" style={{ '--seat': color }} data-testid="riddle-stack">
      {Array.from({ length: shown }, (_, i) => (
        <span key={i} class="stack-back" style={{ '--i': i }}>
          {i === shown - 1 && (
            <>
              <span class="stack-name">{name}</span>
              <i class="board-pin gold" />
            </>
          )}
        </span>
      ))}
      <p class="stack-words">
        {have === 0
          ? `${name} has nothing yet.`
          : `${name} has ${have === 1 ? 'one' : have === 2 ? 'two' : have === 3 ? 'three' : have} of these.`}
        {left > 0 && have > 0 && ` There is ${left === 1 ? 'one' : left} more out there.`}
      </p>
    </div>
  );
}

/** A cross in soft pencil over a face, as somebody would make it: two strokes that do not quite meet. */
function Pencil({ color, flip }: { color: string; flip: boolean }) {
  return (
    <svg
      class={`pencil ${flip ? 'flip' : ''}`}
      viewBox="0 0 100 100"
      style={{ '--lead': color }}
      aria-hidden="true"
    >
      <path d="M12 16C30 34 58 62 88 86" />
      <path d="M86 12C66 36 40 60 14 88" />
    </svg>
  );
}

/** What cork is made of: dark crumbs and pale ones, pressed. Drawn once, by the browser, from two noises. */
function Grain() {
  return (
    <svg class="cork-grain" aria-hidden="true">
      {(
        [
          ['dark', '0.46 0.5', 3, '-3.1 1.72'],
          ['pale', '0.8 0.74', 2, '-4.2 1.9'],
        ] as const
      ).map(([name, frequency, seed, alpha]) => (
        <g key={name}>
          <filter id={`cork-${name}`} x="0" y="0" width="100%" height="100%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency={frequency}
              numOctaves={3}
              seed={seed}
              result="noise"
            />
            <feColorMatrix
              in="noise"
              type="matrix"
              values={`0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 ${alpha}`}
              result="crumbs"
            />
            <feFlood class={`crumb-${name}`} result="paint" />
            <feComposite in="paint" in2="crumbs" operator="in" />
          </filter>
          <rect width="100%" height="100%" filter={`url(#cork-${name})`} />
        </g>
      ))}
    </svg>
  );
}

/**
 * The red string: from the pin at the foot of the question to the three faces under it, and on behind them
 * to the three below, sagging a little. It is tied where the pins are, whatever the window does to the board.
 */
function Strings({ faces }: { faces: number }) {
  const ref = useRef<SVGSVGElement>(null);
  const [runs, setRuns] = useState<readonly string[]>([]);
  useLayoutEffect(() => {
    const svg = ref.current;
    const cork = svg?.parentElement;
    if (!svg || !cork) return;
    const tie = () => {
      const { x: left, y: top } = svg.getBoundingClientRect();
      const at = (pin: Element): readonly [number, number] => {
        const box = pin.getBoundingClientRect();
        return [box.x + box.width / 2 - left, box.y + box.height / 2 - top];
      };
      const from = cork.querySelector('.cork-card > .knot');
      if (!from) return;
      const pins = [...cork.querySelectorAll('.cork-faces .face > .board-pin')].map(at);
      const next = pins.map(([x, y], i) => {
        const [fx, fy] = i < 3 ? at(from) : pins[i - 3]!;
        // It hangs under the straight line between two pins, the more the less upright it runs.
        const sag = 10 + Math.abs(x - fx) * 0.12;
        const n = (v: number): string => v.toFixed(1);
        return `M${n(fx)} ${n(fy)}Q${n((fx + x) / 2)} ${n((fy + y) / 2 + sag)} ${n(x)} ${n(y)}`;
      });
      setRuns((was) => (was.join() === next.join() ? was : next));
    };
    tie();
    const watch = new ResizeObserver(tie);
    for (const el of cork.querySelectorAll('.cork-card, .cork-faces, .cork-said')) watch.observe(el);
    watch.observe(cork);
    return () => watch.disconnect();
  }, [faces]);
  return (
    <svg ref={ref} class="strings" aria-hidden="true">
      {runs.map((d, i) => (
        <path key={i} d={d} />
      ))}
    </svg>
  );
}

// --- The page ---------------------------------------------------------------------------------------

function Page({ session, view, riddle }: { session: Session; view: RiddleView; riddle: Riddle }) {
  const page = view.page!;
  const m = session.mirror;
  const seats = [...m.seats.value].sort((a, b) => a.seat - b.seat);
  const culprit = m.residents.get(riddle.culprit);
  const settled = riddle.stage === 'settled';
  const lay = (answer: 'tell' | 'keep') => {
    const mine = riddle.hands.find(([s]) => s === session.seat)?.[1];
    audio().cue('hand');
    void session.submit({ t: 'riddle.settle', answer: mine === answer ? null : answer });
  };
  const handOn = (answer: 'tell' | 'keep') => riddle.hands.filter(([, a]) => a === answer).map(([s]) => s);
  /** What it takes, and what happens if nobody says: a secret nobody tells is one that is kept. */
  const handsSay = (): string => {
    const split = handOn('tell').length > 0 && handOn('keep').length > 0;
    const takes =
      seats.length < 2
        ? 'It takes your hand.'
        : split
          ? 'A hand on each. Talk it over.'
          : 'It takes both your hands on the same one.';
    return `${takes} If the season ends first, it is kept.`;
  };
  return (
    <div class="page-sheet" data-testid="riddle-page">
      <header class="page-head">
        {culprit && <Portrait who={lookInput(m, culprit)} size={64} />}
        <div>
          <p class="page-kicker">{page.title}</p>
          <h2>{culprit ? `${culprit.given} ${culprit.family}` : ''}</h2>
        </div>
      </header>
      <div class="page-text">
        {page.paragraphs.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
        {settled && view.end && <p class="page-end">{view.end}</p>}
      </div>
      {!settled && (
        <div class="choice" role="group" aria-label="What to do about it">
          {(['tell', 'keep'] as const).map((answer) => {
            const on = handOn(answer);
            return (
              <button
                key={answer}
                type="button"
                class={`choice-place ${answer}`}
                aria-pressed={on.includes(session.seat)}
                data-testid={`riddle-${answer}`}
                onClick={() => lay(answer)}
              >
                <span class="choice-name">{answer === 'tell' ? 'Tell the town' : 'Keep it between us'}</span>
                <span class="choice-says">
                  {answer === 'tell'
                    ? 'By supper everybody will know, and something will be done about it.'
                    : 'Nobody else will ever know. Somebody will remember that you did not say.'}
                </span>
                <span class="choice-hands">
                  {seats.map((s, i) => (
                    <span key={s.seat} class="choice-hand">
                      {on.includes(s.seat) ? (
                        <Hand left={i === 0 && seats.length > 1} color={hex(s.color)} />
                      ) : (
                        <HandPlace left={i === 0 && seats.length > 1} />
                      )}
                    </span>
                  ))}
                </span>
              </button>
            );
          })}
          <p class="choice-status" role="status">
            {view.lender ? `${view.lender.name} will lay the other hand on yours.` : handsSay()}
          </p>
        </div>
      )}
      {settled && (
        <p class="page-sealed">
          {riddle.answer === 'tell' ? 'Told.' : 'Kept between you.'}
          {riddle.lent && ` ${riddle.lent} laid the other hand.`}
        </p>
      )}
    </div>
  );
}
