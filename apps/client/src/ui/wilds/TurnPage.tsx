// The valley's turn (docs/spec/23-two-at-the-table.md, 7), at the back of the Field Guide: the river, the wood
// and the hill sitting for their portraits; how each is with the town, and why; what each means to do at
// midwinter and where; the one thing that would change its mind; and what they have done before, which is why
// the river bends there.
import { useEffect, useRef } from 'preact/hooks';
import type { Session } from '../../app/session';
import { tilePairs } from '../groundHighlight';
import { Portrait } from './Portrait';
import { Sheet } from './Sheet';
import {
  answerCount,
  answerHead,
  lead,
  moveHead,
  named,
  POWER_NAMES,
  type Turn,
  TURN_PAGE,
  yearText,
} from './words';
import './wilds.css';

const S = 192;

/** Goes to a piece of ground and lights it. */
function showGround(session: Session, tiles: readonly number[], tile: number): void {
  session.render?.focus(tile % S, Math.floor(tile / S));
  session.render?.highlight?.({ tiles: tilePairs(tiles), tone: 'both', lit: true });
}

export function TurnPage({ session }: { session: Session }) {
  const m = session.mirror;
  const view = m.wilds.value;
  const tick = m.tick.value;
  const page = useRef<HTMLElement>(null);
  useEffect(() => {
    // The way in is at the foot of the contents: the page starts at its own head all the same.
    page.current?.closest('.book-panel')?.scrollTo?.({ top: 0 });
    return () => session.render?.highlight?.(null);
  }, [session]);
  if (!view) return null;
  const past = [...view.past].filter((p) => p.standing === 'made').reverse();
  return (
    <article class="notebook-page turn-page" data-testid="turn-page" ref={page}>
      <button type="button" class="link-button back" onClick={() => (session.ui.guidePage.value = null)}>
        ← All the pages
      </button>
      <h3 class="species-name">The valley's turn</h3>
      <p class="turn-lead">{lead(view)}</p>
      {view.powers.map((p) => {
        const move = view.moves.find((x) => x.power === p.power);
        return (
          <section key={p.power} class={`turn-one of-${p.power}`} data-testid={`turn-${p.power}`}>
            <figure class="turn-sitter">
              <Portrait power={p.power} face={p.face} />
              <figcaption>
                {named(p.power)} is <em>{p.word}</em>.
              </figcaption>
            </figure>
            <p class="turn-says">{p.says}</p>
            <ul class="turn-why" aria-label={`Why, as far as anybody can tell`}>
              {p.because.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
            {move && <Move session={session} move={move} tick={tick} />}
          </section>
        );
      })}
      {past.length > 0 && (
        <section class="turn-past" data-testid="turn-past">
          <h4>What they have done before</h4>
          <ul>
            {past.map((p) => (
              <li key={`${p.year}-${p.power}`}>
                <button
                  type="button"
                  class="link-button"
                  onClick={() => showGround(session, [p.tile], p.tile)}
                >
                  {p.name ?? POWER_NAMES[p.power]}
                </button>
                <span class="small muted">
                  {POWER_NAMES[p.power]}, {yearText(p.year).toLowerCase()}
                </span>
                {p.why && <span class="turn-past-why">{p.why}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}

function Move({ session, move, tick }: { session: Session; move: Turn; tick: number }) {
  const { have, want } = answerCount(move);
  const coming = move.standing === 'foretold';
  return (
    <div class={`turn-move ${move.standing}`} data-testid={`turn-move-${move.power}`}>
      <h4>{moveHead(move, tick)}</h4>
      <p>{move.text}</p>
      {move.standing !== 'stayed' && <Sheet session={session} move={move} />}
      {coming && (
        <div class={`turn-answer ${move.answered ? 'answered' : ''}`}>
          <h5>{answerHead(move)}</h5>
          <p>{move.answer}</p>
          {!move.answered && (
            <span class="turn-tally" role="img" aria-label={`${have} of ${want}`}>
              {Array.from({ length: want }, (_, i) => (
                <i key={i} class={i < have ? 'got' : ''} />
              ))}
            </span>
          )}
        </div>
      )}
      {move.standing !== 'stayed' && (
        <button
          type="button"
          class="turn-go"
          data-testid={`turn-go-${move.power}`}
          onClick={() => showGround(session, move.tiles, move.tile)}
        >
          {coming ? 'Show me where' : 'Go and see it'}
        </button>
      )}
    </div>
  );
}

/** The Field Guide's way in to it, among its contents. */
export function TurnLink({ session }: { session: Session }) {
  const view = session.mirror.wilds.value;
  if (!view) return null;
  const coming = view.moves.some((x) => x.standing === 'foretold');
  return (
    <button
      type="button"
      class="turn-link"
      data-testid="guide-turn"
      onClick={() => (session.ui.guidePage.value = TURN_PAGE)}
    >
      <span class="turn-link-three">
        {view.powers.map((p) => (
          <Portrait key={p.power} power={p.power} face={p.face} />
        ))}
      </span>
      <span class="turn-link-words">
        <b>The valley's turn</b>
        <span>
          {coming ? 'They have made up their minds.' : 'How the river, the wood and the hill are with you.'}
        </span>
      </span>
    </button>
  );
}
