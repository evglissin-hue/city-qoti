// P12H: three valleys side by side at the head of New Valley, each a small painted map of that very
// valley, its name, its lean's line and the goods it is known for. Picking one carries its seed and
// lean into the form below; "Draw three more" deals again. Arrow keys move between the cards and
// Enter or Space picks the one in focus.
import { useEffect, useRef, useState } from 'preact/hooks';
import { leanCopy } from './leanCopy';
import type { ValleyOffer } from './picker';
import { CARD_MAP_PX, paintValley } from './valleyCards';

function CardMap({ offer }: { offer: ValleyOffer }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    setReady(false);
    void paintValley(offer.seed, offer.lean).then((bitmap) => {
      const c = canvas.current;
      if (!live || !bitmap || !c) return;
      c.getContext('2d')?.drawImage(bitmap, 0, 0, c.width, c.height);
      setReady(true);
    });
    return () => {
      live = false;
    };
  }, [offer.seed, offer.lean]);
  return (
    <div class={`tf-valley-map${ready ? ' is-ready' : ''}`} aria-hidden="true">
      <canvas ref={canvas} width={CARD_MAP_PX} height={CARD_MAP_PX} />
      {!ready && <span class="tf-valley-survey muted">{leanCopy.surveying}</span>}
    </div>
  );
}

export function ValleyPicker({
  offers,
  picked,
  onPick,
  onDeal,
}: {
  offers: readonly ValleyOffer[];
  /** The seed of the offer picked, or null when none is (a plain seed, no lean). */
  picked: string | null;
  onPick: (offer: ValleyOffer) => void;
  onDeal: () => void;
}) {
  const cards = useRef<(HTMLButtonElement | null)[]>([]);
  const focusAt = (k: number) => cards.current[(k + offers.length) % offers.length]?.focus();
  const onKey = (k: number) => (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') focusAt(k + 1);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') focusAt(k - 1);
    else return;
    e.preventDefault();
  };
  const current = offers.findIndex((o) => o.seed === picked);
  return (
    <section class="tf-valleys-offered" aria-labelledby="tf-pick-heading" data-testid="valley-picker">
      <p class="tf-section" id="tf-pick-heading">
        {leanCopy.pickHeading}
      </p>
      <div class="tf-valley-cards" role="radiogroup" aria-labelledby="tf-pick-heading">
        {offers.map((o, k) => (
          <button
            key={`${o.seed}-${o.lean}`}
            ref={(el) => {
              cards.current[k] = el;
            }}
            type="button"
            role="radio"
            aria-checked={o.seed === picked}
            tabIndex={k === (current < 0 ? 0 : current) ? 0 : -1}
            class={`tf-valley-card${o.seed === picked ? ' active' : ''}`}
            data-testid={`valley-card-${k}`}
            data-lean={o.lean}
            data-seed={o.seed}
            onClick={() => onPick(o)}
            onKeyDown={onKey(k)}
          >
            <CardMap offer={o} />
            <span class="tf-valley-card-name">{o.name}</span>
            <span class="tf-valley-lean">{o.leanName}</span>
            <span class="tf-valley-line">{o.line.slice(o.name.length + 2)}</span>
            <span class="tf-valley-goods" aria-label={leanCopy.knownFor(o.goods)}>
              {o.goods.map((g) => (
                <span key={g} class="tf-chip">
                  {g}
                </span>
              ))}
            </span>
          </button>
        ))}
      </div>
      <div class="tf-valleys-foot">
        <button type="button" class="tf-link" data-testid="valley-deal" onClick={onDeal}>
          {leanCopy.deal}
        </button>
        <span class="muted small" data-testid="valley-pick-note">
          {picked ? leanCopy.pickedNote : leanCopy.plainNote}
        </span>
      </div>
    </section>
  );
}
