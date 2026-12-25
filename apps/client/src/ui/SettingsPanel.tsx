import { useState } from 'preact/hooks';
import type { Session } from '../app/session';
import { copy } from './copy';
import { clampScale, INK_STRENGTHS, loadSettings, saveSettings, type UiSettings } from './settings';
import { clampVolume, type AudioSettings } from '../audio/settings';
import { audioSettings, setAudioSettings } from '../audio/store';
import { GuideSetting } from './panels/GuideSetting';
import { MEASURE_COPY } from './panels/measureCopy';

/** Opens "Measure this laptop". The panel brings the renderer, which the title's settings must not wait for. */
const measure = async (session: Session): Promise<void> =>
  (await import('./panels/Measure')).openMeasure(session);

type Quality = 'low' | 'medium' | 'high' | 'ultra';
const QUALITY_KEY = 'qoti.quality.v1';

function loadQuality(): Quality {
  try {
    const q = localStorage.getItem(QUALITY_KEY);
    return q === 'low' || q === 'high' || q === 'ultra' ? q : 'medium';
  } catch {
    return 'medium';
  }
}

function saveQuality(q: Quality): void {
  try {
    localStorage.setItem(QUALITY_KEY, q);
  } catch {
    // Optional storage; the choice still applies now.
  }
}

/** How strongly the picture is inked: paint only, a light hand, or as drawn. */
export function InkSetting({ value, onPick }: { value: number; onPick: (v: number) => void }) {
  const names = [copy.settings.inkNone, copy.settings.inkLight, copy.settings.inkFull];
  return (
    <fieldset class="quality ink">
      <legend>{copy.settings.ink}</legend>
      {INK_STRENGTHS.map((k, i) => (
        <button
          key={k}
          type="button"
          class={value === k ? 'active' : ''}
          aria-pressed={value === k}
          data-testid={`ink-${i}`}
          onClick={() => onPick(k)}
        >
          {names[i]}
        </button>
      ))}
    </fieldset>
  );
}

/** Settings card: quality preset, ink, interface size, calm motion and sound. */
export function SettingsPanel({ session }: { session: Session }) {
  const [s, setS] = useState<UiSettings>(() => loadSettings());
  const [saved, setQuality] = useState<Quality>(() => loadQuality());
  // The preset the renderer runs (`?quality=` may differ from the saved one).
  const quality = session.renderer?.qualityLevel ?? saved;
  if (!session.ui.settingsOpen.value) return null;
  const update = (next: UiSettings) => {
    setS(next);
    saveSettings(next);
  };
  const pickQuality = (q: Quality) => {
    setQuality(q);
    saveQuality(q);
    session.renderer?.setQuality(q);
  };
  const options: [Quality, string][] = [
    ['low', copy.settings.qualityLow],
    ['medium', copy.settings.qualityMedium],
    ['high', copy.settings.qualityHigh],
    ['ultra', copy.settings.qualityUltra],
  ];
  return (
    <div class="modal-backdrop" onClick={() => (session.ui.settingsOpen.value = false)}>
      <div
        class="panel modal settings"
        role="dialog"
        data-testid="settings"
        onClick={(e) => e.stopPropagation()}
      >
        <h3>{copy.settings.heading}</h3>
        <fieldset class="quality">
          <legend>{copy.settings.quality}</legend>
          {options.map(([q, label]) => (
            <button
              key={q}
              type="button"
              class={quality === q ? 'active' : ''}
              data-testid={`quality-${q}`}
              onClick={() => pickQuality(q)}
            >
              {label}
            </button>
          ))}
        </fieldset>
        <InkSetting
          value={s.inkLines}
          onPick={(inkLines) => {
            update({ ...s, inkLines });
            session.renderer?.setPen(inkLines);
          }}
        />
        <label class="scale">
          {copy.settings.uiScale} <strong>{Math.round(s.uiScale * 100)}%</strong>
          <input
            type="range"
            min={80}
            max={140}
            step={5}
            value={Math.round(s.uiScale * 100)}
            data-testid="ui-scale"
            style={{ '--fill': `${((Math.round(s.uiScale * 100) - 80) / 60) * 100}%` }}
            onInput={(e) =>
              update({ ...s, uiScale: clampScale(Number((e.target as HTMLInputElement).value) / 100) })
            }
          />
        </label>
        <label class="check">
          <input
            type="checkbox"
            checked={s.reducedMotion}
            data-testid="reduced-motion"
            onChange={(e) => update({ ...s, reducedMotion: (e.target as HTMLInputElement).checked })}
          />
          <span>
            {copy.settings.reducedMotion} <span class="muted">{copy.settings.reducedMotionHint}</span>
          </span>
        </label>
        <label class="check">
          <input
            type="checkbox"
            checked={s.teaBreak}
            data-testid="tea-break"
            onChange={(e) => update({ ...s, teaBreak: (e.target as HTMLInputElement).checked })}
          />
          <span>
            {copy.settings.teaBreak} <span class="muted">{copy.settings.teaBreakHint}</span>
          </span>
        </label>
        <label class="check">
          <input
            type="checkbox"
            checked={s.shareFrameTimes}
            data-testid="share-frame-times"
            onChange={(e) => update({ ...s, shareFrameTimes: (e.target as HTMLInputElement).checked })}
          />
          <span>
            {copy.settings.shareFrameTimes} <span class="muted">{copy.settings.shareFrameTimesHint}</span>
          </span>
        </label>
        <label class="check">
          <input
            type="checkbox"
            checked={s.editionInFeed}
            data-testid="edition-in-feed"
            onChange={(e) => update({ ...s, editionInFeed: (e.target as HTMLInputElement).checked })}
          />
          <span>
            {copy.settings.editionInFeed} <span class="muted">{copy.settings.editionInFeedHint}</span>
          </span>
        </label>
        <ValleySeed session={session} />
        {session.mirror.settings.value.mode === 'standard' && <ValleyDials session={session} />}
        <EveningLingers session={session} />
        <GuideSetting session={session} />
        <SoundSettings />
        <fieldset class="keep-copy">
          <legend>{copy.settings.keepCopy}</legend>
          <p class="muted">{copy.settings.keepCopyHint}</p>
          <button type="button" data-testid="save-valley-file" onClick={() => void session.exportValley()}>
            {copy.settings.saveCopy}
          </button>
        </fieldset>
        {session.target.mode === 'solo' && <MoveOnline session={session} />}
        <fieldset class="keep-copy" data-testid="measure-card">
          <legend>{MEASURE_COPY.heading}</legend>
          <p class="muted">{MEASURE_COPY.settingsHint}</p>
          <button type="button" data-testid="measure-open" onClick={() => void measure(session)}>
            {MEASURE_COPY.settingsButton}
          </button>
        </fieldset>
        <div class="actions">
          <button type="button" class="primary" onClick={() => (session.ui.settingsOpen.value = false)}>
            {copy.settings.done}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Playtest item 13: the valley's seed, with a button to copy it for a friend. */
function ValleySeed({ session }: { session: Session }) {
  const [copied, setCopied] = useState(false);
  const seed = session.valley?.value?.seed;
  if (!seed) return null;
  const copySeed = async () => {
    try {
      await navigator.clipboard.writeText(seed);
      setCopied(true);
    } catch {
      // Clipboard blocked: the seed is on screen to copy by hand.
    }
  };
  return (
    <p class="valley-seed" data-testid="valley-seed">
      <span class="seed-line">{copy.settings.seedLine(seed)}</span>{' '}
      <button type="button" data-testid="copy-seed" onClick={() => void copySeed()}>
        {copied ? copy.settings.copiedSeed : copy.settings.copySeed}
      </button>
    </p>
  );
}

/** A volume per bus and a mute, saved in this browser. */
export function SoundSettings() {
  const a = audioSettings.value;
  const sliders: [keyof Omit<AudioSettings, 'muted'>, string][] = [
    ['master', copy.settings.master],
    ['music', copy.settings.music],
    ['ambience', copy.settings.ambience],
    ['effects', copy.settings.effects],
  ];
  return (
    <fieldset class="sound" data-testid="sound-settings">
      <legend>{copy.settings.sound}</legend>
      <p class="muted">{copy.settings.soundHint}</p>
      {sliders.map(([key, label]) => (
        <label key={key} class="scale">
          {label} <strong>{Math.round(a[key] * 100)}%</strong>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={Math.round(a[key] * 100)}
            disabled={a.muted}
            data-testid={`volume-${key}`}
            style={{ '--fill': `${Math.round(a[key] * 100)}%` }}
            onInput={(e) =>
              setAudioSettings({
                ...a,
                [key]: clampVolume(Number((e.target as HTMLInputElement).value) / 100, a[key]),
              })
            }
          />
        </label>
      ))}
      <label class="check">
        <input
          type="checkbox"
          checked={a.muted}
          data-testid="mute"
          onChange={(e) => setAudioSettings({ ...a, muted: (e.target as HTMLInputElement).checked })}
        />
        <span>
          {copy.settings.mute} <span class="muted">{copy.settings.muteHint}</span>
        </span>
      </label>
    </fieldset>
  );
}

/** A solo valley can move online (C2C's import path), after a second click to be sure. */
function MoveOnline({ session }: { session: Session }) {
  const [stage, setStage] = useState<'idle' | 'sure' | 'moving' | 'failed'>('idle');
  const go = () => {
    setStage('moving');
    session.moveOnline().catch(() => setStage('failed'));
  };
  const town = session.mirror.settings.value.townName;
  return (
    <fieldset class="keep-copy" data-testid="move-online-card">
      <legend>{copy.settings.together}</legend>
      <p class="muted">
        {stage === 'sure'
          ? copy.settings.moveSure(town)
          : stage === 'failed'
            ? copy.settings.moveFailed
            : copy.settings.togetherHint}
      </p>
      {stage === 'sure' ? (
        <div class="actions">
          <button type="button" class="primary" data-testid="move-online-yes" onClick={go}>
            {copy.settings.moveYes}
          </button>
          <button type="button" onClick={() => setStage('idle')}>
            {copy.settings.moveNo}
          </button>
        </div>
      ) : (
        <button
          type="button"
          data-testid="move-online"
          disabled={stage === 'moving'}
          onClick={() => setStage('sure')}
        >
          {stage === 'moving' ? copy.settings.moving : copy.settings.moveOnline}
        </button>
      )}
    </fieldset>
  );
}

/** The controls card, toggled with "?". */
export function HelpOverlay({ session }: { session: Session }) {
  if (!session.ui.helpOpen.value) return null;
  return (
    <div class="modal-backdrop" onClick={() => (session.ui.helpOpen.value = false)}>
      <div class="panel modal help" role="dialog" data-testid="help" onClick={(e) => e.stopPropagation()}>
        <h3>{copy.help.heading}</h3>
        <dl>
          {copy.help.rows.map(([k, v]) => (
            <div key={k}>
              <dt>
                <kbd>{k}</kbd>
              </dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <p class="muted">{copy.help.footer}</p>
      </div>
    </div>
  );
}

/** The economy and threat dials, for either seat to turn (the sim tells the partner). */
export function ValleyDials({ session }: { session: Session }) {
  const v = session.mirror.settings.value;
  const row = <K extends 'economy' | 'threat'>(
    key: K,
    label: string,
    options: readonly (readonly [string, string, string])[],
  ) => (
    <div class="dial-row" data-testid={`dial-${key}`}>
      <span>{label}</span>
      <div class="dial" role="radiogroup" aria-label={label}>
        {options.map(([id, name, note]) => (
          <button
            key={id}
            type="button"
            role="radio"
            title={note}
            aria-checked={v[key] === id}
            class={v[key] === id ? 'active' : ''}
            data-testid={`settings-${key}-${id}`}
            onClick={() =>
              v[key] !== id && session.submit({ t: 'valley.setSettings', settings: { [key]: id } })
            }
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  );
  return (
    <fieldset class="dials" data-testid="valley-dials">
      <legend>{copy.settings.dials}</legend>
      <p class="muted">
        {session.target.mode === 'solo' ? copy.settings.dialsHintSolo : copy.settings.dialsHint}
      </p>
      {row('economy', copy.title.economy, copy.title.economyOptions)}
      {row('threat', copy.title.threat, copy.title.threatOptions)}
    </fieldset>
  );
}

/** The lingering evening, a valley setting either seat may turn (absent means on). */
export function EveningLingers({ session }: { session: Session }) {
  const on = session.mirror.settings.value.eveningLingers !== false;
  return (
    <label class="check" data-testid="evening-lingers-row">
      <input
        type="checkbox"
        checked={on}
        data-testid="evening-lingers"
        onChange={(e) =>
          session.submit({
            t: 'valley.setSettings',
            settings: { eveningLingers: (e.target as HTMLInputElement).checked },
          })
        }
      />
      <span>
        {copy.settings.eveningLingers}{' '}
        <span class="muted">
          {session.target.mode === 'solo'
            ? copy.settings.eveningLingersHintSolo
            : copy.settings.eveningLingersHint}
        </span>
      </span>
    </label>
  );
}
