// What New Valley opens with: three valleys side by side, each a card with a picture of what one of its kind becomes,
// the survey map of that very valley stuck on its corner like a stamp, and what there is of water, soil, woods, stone
// and room, counted from the ground itself. A fourth choice, an ordinary valley, stands until a card is picked. The
// one looked at (or else the one picked) is read out on the sheet below (ValleySheet). Arrow keys move among the four;
// Enter or Space picks the one in focus.
import { useEffect, useRef, useState } from 'preact/hooks';
import { GoodIcon } from '../../ui/goodIcons';
import { Glyph } from '../../ui/icons';
import '../../ui/styles/goods.css';
import { content } from '@qoti/content';
import { EMBLEMS, ORDINARY_EMBLEM, PICTURES, SURVEY_MARKS } from './kinds';
import { leanCopy } from './leanCopy';
import type { ValleyOffer, ValleyWords } from './picker';
import { CARD_MAP_PX, surveyValley, type Surveyed as SurveyedValley } from './valleyCards';
import { SURVEYED, type ValleySurvey } from './valleySurvey';

/** A valley's map and marks, null until the surveyor is back from it. */
function useSurvey({ seed, lean }: ValleyOffer): SurveyedValley | null {
  const [found, setFound] = useState<SurveyedValley | null>(null);
  useEffect(() => {
    let live = true;
    setFound(null);
    void surveyValley(seed, lean).then((s) => live && setFound(s));
    return () => {
      live = false;
    };
  }, [seed, lean]);
  return found;
}

function MapStamp({ map }: { map: ImageBitmap | null | undefined }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = canvas.current;
    if (map && c) c.getContext('2d')?.drawImage(map, 0, 0, c.width, c.height);
  }, [map]);
  return (
    <span class={`tf-valley-map${map ? ' is-ready' : ''}`} aria-hidden="true">
      <canvas ref={canvas} width={CARD_MAP_PX} height={CARD_MAP_PX} />
      {!map && <span class="tf-valley-survey">{leanCopy.surveying}</span>}
    </span>
  );
}

/** Five marks for each thing surveyed, a row of pips under its pictogram. */
function SurveyMarks({ survey }: { survey: ValleySurvey | null }) {
  return (
    <span class={`tf-survey${survey ? ' is-ready' : ''}`}>
      {SURVEYED.map((k) => {
        const n = survey?.[k] ?? 0;
        const full = leanCopy.marks(leanCopy.surveyed[k], n);
        return (
          <span
            key={k}
            class="tf-survey-mark"
            data-survey={k}
            data-marks={n}
            title={survey ? full : undefined}
          >
            <Glyph id={SURVEY_MARKS[k]} />
            <span class="tf-survey-word">{leanCopy.survey[k]}</span>
            <span class="tf-pips" role="img" aria-label={full}>
              {[1, 2, 3, 4, 5].map((at) => (
                <i key={at} class={at <= n ? 'on' : ''} />
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
}

function ValleyCard({ offer: o, picked }: { offer: ValleyOffer; picked: boolean }) {
  const found = useSurvey(o);
  const goods = content.leanById.get(o.lean)?.goods ?? [];
  return (
    <>
      <span class="tf-valley-picture">
        <img
          src={PICTURES[o.lean]}
          alt=""
          decoding="async"
          draggable={false}
          onLoad={(e) => e.currentTarget.classList.add('is-loaded')}
        />
        <MapStamp map={found?.map} />
        {picked && (
          <span class="tf-valley-chosen" aria-hidden="true">
            <Glyph id="check" />
          </span>
        )}
      </span>
      <span class="tf-valley-plate">
        <span class="roundel" aria-hidden="true">
          <Glyph id={EMBLEMS[o.lean]} />
        </span>
        <span class="tf-valley-names">
          <span class="tf-valley-kind">{leanCopy.kinds[o.lean]}</span>
          <span class="tf-valley-card-name">{leanCopy.in(o.name)}</span>
        </span>
        <span class="tf-valley-goods" role="img" aria-label={leanCopy.knownFor(o.goods)}>
          {goods.map((g) => (
            <GoodIcon key={g} good={g} />
          ))}
        </span>
      </span>
      <span class="tf-valley-line">{o.line.slice(o.name.length + 2)}</span>
      <SurveyMarks survey={found?.survey ?? null} />
    </>
  );
}

export function ValleyPicker({
  offers,
  picked,
  onPick,
  onLook,
  onDeal,
}: {
  offers: readonly ValleyOffer[];
  /** The seed of the offer picked, or null when none is (an ordinary valley). */
  picked: string | null;
  onPick: (offer: ValleyOffer | null) => void;
  /** The one under the pointer or in focus (null is the ordinary valley), or undefined when none is. */
  onLook: (offer: ValleyOffer | null | undefined) => void;
  onDeal: () => void;
}) {
  // The four choices in the order the arrows go through them: the cards, then the ordinary valley.
  const choices: (ValleyOffer | null)[] = [...offers, null];
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const focusAt = (k: number) => buttons.current[(k + choices.length) % choices.length]?.focus();
  const current = Math.max(
    0,
    choices.findIndex((o) => (o?.seed ?? null) === picked),
  );
  const radio = (o: ValleyOffer | null, k: number) => ({
    ref: (el: HTMLButtonElement | null) => {
      buttons.current[k] = el;
    },
    type: 'button' as const,
    role: 'radio' as const,
    'aria-checked': (o?.seed ?? null) === picked,
    // The row is entered at its first card until one is picked, never at the plate after it.
    tabIndex: k === (current === offers.length ? 0 : current) ? 0 : -1,
    onClick: () => onPick(o),
    onPointerEnter: () => onLook(o),
    onPointerLeave: () => onLook(undefined),
    onFocus: () => onLook(o),
    onBlur: () => onLook(undefined),
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') focusAt(k + 1);
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') focusAt(k - 1);
      else return;
      e.preventDefault();
    },
  });
  return (
    <section class="tf-valleys-offered" aria-labelledby="tf-step-heading" data-testid="valley-picker">
      <div class="tf-valley-choices" role="radiogroup" aria-labelledby="tf-step-heading">
        <div class="tf-valley-cards">
          {offers.map((o, k) => (
            <button
              key={`${o.seed}-${o.lean}`}
              {...radio(o, k)}
              class={`tf-valley-card${o.seed === picked ? ' active' : ''}`}
              data-testid={`valley-card-${k}`}
              data-lean={o.lean}
              data-seed={o.seed}
            >
              <ValleyCard offer={o} picked={o.seed === picked} />
            </button>
          ))}
        </div>
        <div class="tf-valleys-foot">
          <button
            {...radio(null, offers.length)}
            class={`tf-plate tf-ordinary${picked === null ? ' active' : ''}`}
            data-testid="valley-none"
          >
            <span class="roundel">
              <Glyph id={ORDINARY_EMBLEM} />
            </span>
            {leanCopy.ordinary.kind}
          </button>
          <button type="button" class="tf-plate" data-testid="valley-deal" onClick={onDeal}>
            {leanCopy.deal}
          </button>
        </div>
      </div>
    </section>
  );
}

/** What there is to know of the valley looked at: what is easy there, what to mind, and what one would do first. */
export function ValleySheet({ words }: { words: ValleyWords }) {
  const { lean, kind, good, mind, first } = words;
  const says = [
    ['smile', leanCopy.easy, good],
    ['emote-think', leanCopy.mind, mind],
    ['earthworks', leanCopy.first, leanCopy.firstThings(first)],
  ] as const;
  return (
    <div class="tf-valley-sheet" data-testid="valley-sheet" data-lean={lean ?? 'ordinary'}>
      <p class="tf-sheet-kind">
        <Glyph id={lean ? EMBLEMS[lean] : ORDINARY_EMBLEM} />
        {kind}
      </p>
      <dl>
        {says.map(([icon, what, text]) => (
          <div key={what}>
            <dt>
              <Glyph id={icon} />
              {what}
            </dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
