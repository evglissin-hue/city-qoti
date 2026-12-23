// The other side of a place's card: what happened here. A cord runs down the page and what each thing left
// hangs from it, oldest at the top, with a tag where the year turns; beside each is the sentence as it was
// written that day, in the ink of its season, and under it somebody who comes here says their piece. The
// cord ends loose while the place has room for more.
import { KEEPSAKES } from '@qoti/content';
import type { PlaceView } from '@qoti/sim';
import type { Session } from '../../app/session';
import { thingsWord } from '../../input/stakeWords';
import { lookInput } from '../../render/lookInput';
import { Glyph } from '../icons';
import { Portrait } from '../Portrait';
import { KeepsakePicture } from './KeepsakePicture';
import { toldAt, type ToldMemory } from './telling';
import './memories.css';

function Entry({ session, t }: { session: Session; t: ToldMemory }) {
  const m = session.mirror;
  const who = t.teller;
  return (
    <li class={`hung in-season-${t.season}`} data-testid={`memory-${t.memory.kind}`}>
      <figure class="keep" title={t.leaves}>
        <KeepsakePicture shape={t.shape} letters={t.letters} title={t.leaves} />
      </figure>
      <div class="entry">
        <p class="when">{t.day}</p>
        <p class="hand">{t.memory.text}</p>
        {who ? (
          <div class="said">
            <button
              type="button"
              class="teller"
              title={`${who.given} ${who.family}`}
              onClick={() => (session.ui.selection.value = { kind: 'resident', id: who.id })}
            >
              <Portrait who={lookInput(m, who)} size={42} mood={who.moodBand} />
            </button>
            <p class="line">
              <q>{t.line}</q>
              <cite>
                {who.given} {who.family}
              </cite>
            </p>
          </div>
        ) : (
          <p class="nobody">{t.line}</p>
        )}
      </div>
    </li>
  );
}

/** What the loose end of the cord says: how much more a place can keep. */
export function roomWords(n: number): string {
  const left = KEEPSAKES.most - n;
  if (left <= 0) return 'The string is full. For anything more, the least of these makes room.';
  return `There is room on the string for ${left === 1 ? 'one more' : `${thingsWord(left).split(' ')[0]} more`}.`;
}

export function WhatHappened({ session, p, onBack }: { session: Session; p: PlaceView; onBack: () => void }) {
  const told = toldAt(session.mirror, p);
  let year = '';
  return (
    <div class="happened" data-testid="place-happened">
      <header class="happened-head">
        <h4>What happened here</h4>
        <button type="button" class="turn-over" data-testid="place-turn-back" onClick={onBack}>
          <Glyph id="undo" />
          <span>Turn it over</span>
        </button>
      </header>
      <ol class="cord">
        {told.flatMap((t) => {
          const turned = t.year !== year;
          year = t.year;
          return [
            ...(turned
              ? [
                  <li key={t.year} class="year-tag">
                    <span>{t.year}</span>
                  </li>,
                ]
              : []),
            <Entry key={`${t.memory.day}:${t.memory.kind}`} session={session} t={t} />,
          ];
        })}
        <li class="loose-end">{roomWords(told.length)}</li>
      </ol>
      <p class="where-it-stands">
        It all belongs to this spot. A bench can be nudged a tile or two; take it farther and this stays
        behind, and by six in the morning it is gone.
      </p>
    </div>
  );
}

/** On the front of the card: the same things on a line, and the way round to the back. */
export function OnALine({ session, p, onOpen }: { session: Session; p: PlaceView; onOpen: () => void }) {
  const told = toldAt(session.mirror, p);
  if (told.length === 0) return null;
  const words = thingsWord(told.length);
  return (
    <button type="button" class="on-a-line" data-testid="place-remembers" onClick={onOpen}>
      <span class="line-of-them" aria-hidden="true">
        <svg class="slack" viewBox="0 0 300 26" preserveAspectRatio="none">
          <path class="slack-ink" d="M0 4C70 24 230 24 300 4" />
          <path class="slack-cord" d="M0 4C70 24 230 24 300 4" />
        </svg>
        {told.slice(-KEEPSAKES.most).map((t, i, all) => (
          <span
            key={`${t.memory.day}:${t.memory.kind}`}
            class="pegged"
            style={{ '--at': `${((i + 1) / (all.length + 1)) * 100}%`, '--turn': `${(i % 3) - 1}` }}
          >
            <KeepsakePicture shape={t.shape} letters={t.letters} />
          </span>
        ))}
      </span>
      <span class="on-a-line-words">
        {words.charAt(0).toUpperCase()}
        {words.slice(1)} happened here
        <Glyph id="arrow" class="go" />
      </span>
    </button>
  );
}
