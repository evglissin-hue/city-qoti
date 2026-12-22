import { useEffect, useRef, useState } from 'preact/hooks';
import { CrashBoundary } from '../ui/CrashCard';
import { GameUI } from '../ui/GameUI';
import { setCrashHost } from './crash';
import { setPictureSource } from '../ui/pictures';
import { DEBUG } from './debug';
import { MOCK_OVERLAY, overlayMocks } from './fixture';
import { inkPictureSource } from './inkPictures';
import { reportContext } from './reportContext';
import { Session, type SessionTarget } from './session';
import { ValleyGate } from './title/ValleyGate';

/** How long the gate fades over the valley once it is ready (title/valleyGate.css). */
const GATE_FADE_MS = 560;

let current: Session | null = null;

/** The session on screen, for the debug hook. */
export function currentSession(): Session | null {
  return current;
}

export function GameView({
  target,
  openInvite,
  onLeave,
  onMove,
  onNewValley,
}: {
  target: SessionTarget;
  openInvite: boolean;
  onLeave: () => void;
  /** A solo valley moved online; open the new one. */
  onMove?: (target: SessionTarget) => void;
  /** The chapter card's "Found a new valley": leave for the title with a fresh seed. */
  onNewValley?: () => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [session] = useState(() => new Session(target));
  session.onMove = onMove ?? null;
  session.onNewValley = onNewValley ?? null;

  useEffect(() => {
    current = session;
    // The books' pictures (the seam in ui/pictures.ts): V4B's ink and wash of this valley.
    const source = inkPictureSource(session);
    setPictureSource(source);
    if (openInvite) session.ui.inviteOpen.value = true;
    // A crash from here on is kept with this valley (app/crash.ts).
    setCrashHost({ target: session.target, context: () => reportContext(session) });
    if (container.current) void session.start(container.current);
    return () => {
      setCrashHost(null);
      session.close();
      if (current === session) current = null;
      setPictureSource(null);
    };
  }, [session, openInvite]);

  const phase = session.phase.value;
  useEffect(() => {
    if (phase === 'failed' && session.oldValley) onLeave();
  }, [phase]);
  useEffect(() => {
    if (phase === 'ready' && DEBUG && MOCK_OVERLAY) void overlayMocks(session);
  }, [phase === 'ready']);
  // The gate stays a moment after the valley is ready, fading over it.
  const [atGate, setAtGate] = useState(true);
  useEffect(() => {
    if (phase !== 'ready') {
      setAtGate(true);
      return;
    }
    const gone = setTimeout(() => setAtGate(false), GATE_FADE_MS);
    return () => clearTimeout(gone);
  }, [phase === 'ready']);
  return (
    <div class="game">
      <div class="viewport" ref={container} />
      {phase === 'ready' && (
        <CrashBoundary>
          <GameUI session={session} onLeave={onLeave} />
        </CrashBoundary>
      )}
      {atGate && (
        <ValleyGate open={phase === 'loading' || phase === 'ready'} leaving={phase === 'ready'}>
          {phase === 'failed' ? (
            <>
              <p class="error">{session.error.value}</p>
              <button type="button" onClick={onLeave}>
                Back to the title
              </button>
            </>
          ) : (
            <p>{phase === 'connecting' ? 'Knocking on the valley gate...' : 'Unpacking the valley...'}</p>
          )}
        </ValleyGate>
      )}
    </div>
  );
}
