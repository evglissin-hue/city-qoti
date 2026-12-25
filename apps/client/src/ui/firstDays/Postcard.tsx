// The surveyor's welcome: a picture postcard, set down beside the town it is about. On it is what a village of this kind
// comes to, the picture it was chosen by (app/title/kinds.ts); then a sentence or two that go by the kind of valley,
// and two ways on: to be shown, one thing at a time, or to be left alone. It covers nothing and holds nobody up; the
// clock waits for it (ui/panels/Guide.tsx), and so does whoever wants to look round first.
import { useEffect, useRef } from 'preact/hooks';
import type { Session } from '../../app/session';
import { pictureOf } from '../../app/title/kinds';
import { isTyping } from '../../input/typing';
import { cardQueue } from '../cards';
import { guideCopy, helloFor } from '../guide';
import { SurveyorStamp } from '../SurveyorStamp';
import { centerTown, frameTownBeside } from './camera';
import { halfOf, usePartner } from './partner';

export function Postcard({
  session,
  onStart,
  onSkip,
}: {
  session: Session;
  onStart: () => void;
  onSkip: () => void;
}) {
  const { townName, lean } = session.mirror.settings.value;
  const partner = usePartner(session);
  const card = useRef<HTMLElement>(null);
  const start = useRef(onStart);
  start.current = onStart;
  // The card lies on the left; the town it is about stands in the light beside it, until it is put away.
  useEffect(() => {
    const framed = !!card.current && frameTownBeside(session, card.current);
    return () => {
      if (framed) centerTown(session);
    };
  }, [session]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      // (Whatever lies over it has Escape first: the invitation, a letter.)
      if (e.key !== 'Escape' || isTyping(e) || session.ui.inviteOpen.value || cardQueue(session).length > 0)
        return;
      e.stopPropagation();
      start.current();
    };
    addEventListener('keydown', key, true);
    return () => removeEventListener('keydown', key, true);
  }, [session]);
  return (
    <section
      ref={card}
      class="guide-postcard"
      data-testid="guide-welcome"
      data-lean={lean ?? 'ordinary'}
      aria-label={guideCopy.welcomeFrom}
    >
      <div class="postcard-edge">
        <div class="postcard-sheet">
          <div class="postcard-picture" aria-hidden="true">
            <img src={pictureOf(lean)} alt="" decoding="async" draggable={false} />
          </div>
          <span class="postage guide-postage" aria-hidden="true">
            <SurveyorStamp />
          </span>
          <h2 class="postcard-heading">{guideCopy.welcomeTo(townName)}</h2>
          <p class="postcard-words" data-testid="guide-hello">
            {helloFor(lean, townName)}
          </p>
          {partner && (
            <p class="postcard-half" data-testid="guide-half">
              {guideCopy.half[halfOf(session)]}
            </p>
          )}
          <p class="postcard-signed">{guideCopy.signed}</p>
          <div class="postcard-ways">
            <button type="button" class="primary" data-testid="guide-start" onClick={onStart}>
              {guideCopy.start}
            </button>
            <button
              type="button"
              class="postcard-skip"
              data-testid="guide-skip"
              title={guideCopy.skipHint}
              onClick={onSkip}
            >
              {guideCopy.skip}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
