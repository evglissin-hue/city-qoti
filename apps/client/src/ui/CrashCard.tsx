import { Component, type ComponentChildren } from 'preact';
import { crashed, dismissCrash, reportCrash } from '../app/crash';

// P13: what a player sees when something breaks. Calm, in voice, with a way back: the valley's
// turns are kept by the room (online) or on this device (solo), so a reload loses nothing played.

/** The card over the valley while a crash is on show (app/crash.ts). */
export function CrashCard() {
  const crash = crashed.value;
  if (!crash) return null;
  const kept =
    crash.kept === true
      ? 'A note about it has gone to the builders.'
      : crash.kept === false
        ? 'The builders will want to hear about it.'
        : 'A note about it is on its way to the builders.';
  const card = (
    <div
      class={`panel modal crash-card${crash.fatal ? '' : ' crash-card-corner'}`}
      role="alertdialog"
      aria-labelledby="crash-title"
      data-testid="crash-card"
    >
      <h3 id="crash-title">Something came loose</h3>
      <p>
        {crash.fatal
          ? 'Part of the town paperwork tore clean off.'
          : 'Something behind the scenes tripped over its own feet.'}{' '}
        The valley itself is safe: every turn up to now is kept. {kept}
      </p>
      <p class="crash-detail">{crash.message}</p>
      <div class="actions">
        {!crash.fatal && (
          <button type="button" data-testid="crash-carry-on" onClick={dismissCrash}>
            Carry on
          </button>
        )}
        <button type="button" class="primary" data-testid="crash-reload" onClick={() => location.reload()}>
          Reload the valley
        </button>
      </div>
    </div>
  );
  // A passing error leaves the valley playable: the card waits in a corner. A fatal one took part of
  // the screen with it, so the card stands over the valley.
  return crash.fatal ? <div class="modal-backdrop crash-backdrop">{card}</div> : card;
}

/**
 * Catches a render error below it, reports it once and steps away; the card at the root says what
 * happened. Round the game's interface, the world keeps drawing underneath, so the player can still
 * see their town while they reload.
 */
export class CrashBoundary extends Component<{ children: ComponentChildren }, { failed: boolean }> {
  override state = { failed: false };

  static override getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(error: unknown): void {
    void reportCrash(error, 'interface', { fatal: true });
  }

  override render() {
    // The one card at the root (main.tsx) shows the crash; here the failed part just steps away.
    return this.state.failed ? null : this.props.children;
  }
}
