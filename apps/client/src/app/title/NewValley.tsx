import { randomId } from '@qoti/protocol';
import type { ValleySettings } from '@qoti/sim';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { copy } from '../../ui/copy';
import { guideCopy } from '../../ui/guide';
import type { PlayerProfile } from '../profile';
import type { NewValleyForm } from './actions';
import { leanCopy } from './leanCopy';
import { dealAround, dealValleys, wordsFor, type ValleyOffer } from './picker';
import { ValleyPicker, ValleySheet } from './ValleyPicker';
import { YouFields } from './You';

const cardSeed = () => randomId().slice(0, 12);

/**
 * The second step of making a valley: which one it is to be, over the whole window; and on the board under the
 * cards who is coming, what the town is called, and the button that says what it founds. The seed and the dials
 * are a leaf that folds out from More.
 */
export function NewValley({
  mode,
  onMode,
  form,
  onForm,
  profile,
  onProfile,
  fresh,
  busy,
  error,
  onFound,
  onBack,
}: {
  mode: 'online' | 'solo';
  onMode: (mode: 'online' | 'solo') => void;
  form: NewValleyForm;
  onForm: (patch: Partial<NewValleyForm>) => void;
  profile: PlayerProfile;
  onProfile: (p: PlayerProfile) => void;
  fresh: boolean;
  busy: boolean;
  error: string | null;
  onFound: () => void;
  onBack: () => void;
}) {
  const { creative } = form;
  // The valleys on offer, dealt once a visit to the step (keeping the one picked, if any).
  const [offers, setOffers] = useState<ValleyOffer[]>(() =>
    dealAround(form.lean && form.seed ? { seed: form.seed, lean: form.lean } : null, cardSeed),
  );
  const [looked, setLooked] = useState<ValleyOffer | null | undefined>(undefined);
  const picked = (form.lean && offers.find((o) => o.seed === form.seed)) || null;
  const town = form.town.trim() || copy.title.townPlaceholder;
  const dial = (
    kind: 'economy' | 'threat',
    options: readonly (readonly [string, string, string])[],
    value: ValleySettings['economy'] | ValleySettings['threat'],
  ) => (
    <fieldset class={`tf-dial ${kind}`} disabled={creative}>
      <legend>{kind === 'economy' ? copy.title.economy : copy.title.threat}</legend>
      <div
        class="dial"
        role="radiogroup"
        aria-label={kind === 'economy' ? copy.title.economy : copy.title.threat}
      >
        {options.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={value === id}
            class={value === id ? 'active' : ''}
            data-testid={`${kind}-${id}`}
            onClick={() => onForm({ [kind]: id } as Partial<NewValleyForm>)}
          >
            {label}
          </button>
        ))}
      </div>
      <p class="muted dial-note">
        {creative ? copy.title.creativeHint : options.find(([id]) => id === value)?.[2]}
      </p>
    </fieldset>
  );
  return (
    <section class="tf-step tf-new-step" data-testid="new-step" aria-labelledby="tf-step-heading">
      <h2 id="tf-step-heading" class="enamel" tabIndex={-1} data-step-heading>
        {leanCopy.pickHeading}
      </h2>
      <ValleyPicker
        offers={offers}
        picked={picked?.seed ?? null}
        onPick={(o) => onForm(o ? { seed: o.seed, lean: o.lean } : { seed: '', lean: undefined })}
        onLook={setLooked}
        onDeal={() => {
          setOffers(dealValleys(cardSeed));
          // A valley no longer on offer is no longer picked.
          if (form.lean) onForm({ seed: '', lean: undefined });
        }}
      />
      <div class="tf-new-board">
        <ValleySheet words={wordsFor(looked === undefined ? picked : looked)} />
        <div class="tf-founders">
          <div class="tf-switch" role="radiogroup" aria-label={copy.title.modeLabel}>
            {(['online', 'solo'] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={mode === m}
                class={mode === m ? 'active' : ''}
                data-testid={`mode-${m}`}
                onClick={() => onMode(m)}
              >
                {copy.title[m]}
              </button>
            ))}
          </div>
          <YouFields profile={profile} onChange={onProfile} />
          <label class="tf-field">
            <span>{copy.title.townName}</span>
            <input
              value={form.town}
              maxLength={32}
              placeholder={copy.title.townPlaceholder}
              data-testid="town-name"
              autocomplete="off"
              onInput={(e) => onForm({ town: (e.target as HTMLInputElement).value })}
            />
          </label>
        </div>
        {error && (
          <p class="error" role="alert">
            {error}
          </p>
        )}
        <div class="tf-step-actions">
          <button type="button" class="tf-back" data-testid="title-back" onClick={onBack}>
            {copy.title.back}
          </button>
          <div class="tf-options">
            {!creative && (
              <label class="tf-check" title={guideCopy.showHint}>
                <input
                  type="checkbox"
                  checked={form.guide}
                  data-testid="guide-new"
                  onChange={(e) => onForm({ guide: (e.target as HTMLInputElement).checked })}
                />
                {guideCopy.show}
              </label>
            )}
            <label class="tf-check" title={copy.title.creativeHint}>
              <input
                type="checkbox"
                checked={creative}
                data-testid="creative"
                onChange={(e) => onForm({ creative: (e.target as HTMLInputElement).checked })}
              />
              {copy.title.creative}
            </label>
            <MoreLeaf>
              {fresh && (
                <p class="muted small" data-testid="fresh-note">
                  {copy.title.freshNote}
                </p>
              )}
              <label class="tf-field">
                <span>{copy.title.seed}</span>
                <input
                  value={form.seed}
                  maxLength={64}
                  placeholder={copy.title.seedPlaceholder}
                  data-testid="seed"
                  autocomplete="off"
                  // A typed seed is a plain seed: no lean.
                  onInput={(e) => onForm({ seed: (e.target as HTMLInputElement).value, lean: undefined })}
                />
              </label>
              {dial('economy', copy.title.economyOptions, form.economy)}
              {dial('threat', copy.title.threatOptions, form.threat)}
            </MoreLeaf>
          </div>
          <button
            type="button"
            class="primary big tf-found"
            data-testid="found-valley"
            disabled={busy}
            onClick={onFound}
          >
            <span>{copy.title.foundIn(town, picked?.name ?? leanCopy.ordinary.name)}</span>
            {mode === 'online' && <small>{copy.title.thenInvite}</small>}
          </button>
        </div>
      </div>
    </section>
  );
}

/** More: the seed and the dials, on a leaf over the cards. Escape, or a click anywhere else, folds it away. */
function MoreLeaf({ children }: { children: ComponentChildren }) {
  const leaf = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const fold = (e: Event) => {
      const el = leaf.current;
      if (!el?.open) return;
      if (e instanceof KeyboardEvent) {
        if (e.key !== 'Escape') return;
        // The step's own Escape goes back to the menu; this one was for the leaf.
        e.preventDefault();
        el.querySelector('summary')?.focus();
      } else if (el.contains(e.target as Node)) return;
      el.open = false;
    };
    document.addEventListener('keydown', fold, true);
    document.addEventListener('pointerdown', fold, true);
    return () => {
      document.removeEventListener('keydown', fold, true);
      document.removeEventListener('pointerdown', fold, true);
    };
  }, []);
  return (
    <details class="tf-more-options" ref={leaf}>
      <summary>{copy.title.more}</summary>
      <div class="tf-more-leaf">{children}</div>
    </details>
  );
}
