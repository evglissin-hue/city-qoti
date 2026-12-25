import { DEBUG } from '../app/debug';
import { duetStage } from '../app/duet';
import type { Session } from '../app/session';
import { strollUi } from '../app/stroll';
import { cardQueue, lamplit, waitingWords, waitsBehind } from './cards';
import { BookTabs } from './BookTabs';
import { BuilderNote } from './BuilderNote';
import { DebugOverlay, Dialogs, InviteDialog, Toasts } from './Overlays';
import { DuetInvitation, DuetStage } from './duet/Duet';
import { EmoteBubbles, EmoteWheel } from './Emotes';
import { minimapShown } from './Minimap';
import { panels } from './panels';
import { PresenceLabels } from './Presence';
import { RemovalConfirm } from './RemovalConfirm';
import { HelpOverlay, SettingsPanel } from './SettingsPanel';
import { Toolbar } from './Toolbar';
import { Tips } from './Tips';
import { TopBar } from './TopBar';
import { StrollView } from './walk/StrollView';
import './styles/game';
import { seasonKey } from './seasons';

/** ?clean hides the debug numbers, for screenshots. */
const CLEAN = new URLSearchParams(location.search).has('clean');

/** Everything drawn over the canvas once a valley is ready. */
export function GameUI({ session, onLeave }: { session: Session; onLeave: () => void }) {
  const open = session.ui.panel.value;
  const book = open ? panels.find((p) => p.id === open && p.side === 'book') : undefined;
  // Photo mode hides everything but its own strip.
  if (session.ui.photo.value) {
    const strip = panels.find((p) => p.id === 'photo');
    // The strip takes the season's paper and the lamplight like the rest of the interface.
    const photoTick = session.mirror.tick.value;
    return (
      <div
        class={`game-ui photo-mode season-${seasonKey(photoTick)} ${lamplit(photoTick) ? 'lamplight' : ''}`}
      >
        {strip && <strip.component session={session} />}
        <Tips />
      </div>
    );
  }
  // Both hands full: something that takes two has the whole window (ui/duet/).
  const act = duetStage.value;
  if (act)
    return (
      <div class={`game-ui season-${seasonKey(session.mirror.tick.value)}`}>
        <DuetStage session={session} at={act} />
        <EmoteBubbles session={session} />
        <Toasts session={session} />
      </div>
    );
  // Out on the evening walk there is the street, and what one might say of it.
  if (strollUi.value) {
    const out = session.mirror.tick.value;
    return (
      <div class={`game-ui strolling season-${seasonKey(out)} ${lamplit(out) ? 'lamplight' : ''}`}>
        <StrollView session={session} />
        <DuetInvitation session={session} />
        <Toasts session={session} />
        <Dialogs session={session} />
        <EmoteWheel session={session} />
        <EmoteBubbles session={session} />
        <HelpOverlay session={session} />
        <BuilderNote session={session} />
        {DEBUG && !CLEAN && <DebugOverlay session={session} />}
      </div>
    );
  }
  // The paper takes a faint tint of the season.
  const tick = session.mirror.tick.value;
  const season = seasonKey(tick);
  // Cards wait their turn; the first to arrive is the one on show.
  const queue = cardQueue(session);
  const front = queue[0];
  const waits = (id: string) => waitsBehind(id, front);
  return (
    <div
      class={`game-ui season-${season} ${lamplit(tick) ? 'lamplight' : ''} ${minimapShown(session) ? 'with-minimap' : ''} ${session.ui.teaBreak.value ? 'tea-break' : ''}`}
    >
      {panels
        .filter((p) => p.side === 'world')
        .map((p) => (
          <p.component key={p.id} session={session} />
        ))}
      <PresenceLabels session={session} />
      <TopBar session={session} onLeave={onLeave} />
      {/* The left column steps aside while a book is open, so only one thing talks at a time. */}
      {!book && (
        <aside class="side left">
          {panels
            .filter((p) => p.side === 'left')
            .map((p) => (
              <p.component key={p.id} session={session} />
            ))}
        </aside>
      )}
      {book && (
        <aside class={`book-slot ${book.wide ? 'wide' : ''}`} data-panel={book.id}>
          <BookTabs session={session} id={book.id} />
          <book.component key={book.id} session={session} />
        </aside>
      )}
      <aside class="side right">
        {panels
          .filter((p) => p.side === 'right')
          .map((p) => (
            <p.component key={p.id} session={session} />
          ))}
      </aside>
      <Toolbar session={session} />
      <Toasts session={session} />
      <Dialogs session={session} />
      <InviteDialog session={session} />
      <RemovalConfirm />
      <SettingsPanel session={session} />
      <BuilderNote session={session} />
      <EmoteWheel session={session} />
      <EmoteBubbles session={session} />
      <HelpOverlay session={session} />
      {panels
        .filter((p) => p.side === 'overlay')
        .map((p) =>
          waits(p.id) ? (
            <div key={p.id} class="card-waiting" hidden>
              <p.component session={session} />
            </div>
          ) : (
            <p.component key={p.id} session={session} />
          ),
        )}
      {queue.length > 1 && (
        <div class="card-stack" data-testid="card-stack" title="Each opens when you close the one before it.">
          <span class="card-stack-sheets" aria-hidden="true">
            <i />
            <i />
          </span>
          <span>{waitingWords(queue.length - 1)}</span>
        </div>
      )}
      <Tips />
      {DEBUG && !CLEAN && <DebugOverlay session={session} />}
    </div>
  );
}
