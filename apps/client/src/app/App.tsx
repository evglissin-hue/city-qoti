import { useEffect, useState } from 'preact/hooks';
import { DEBUG } from './debugFlag';
import type { GameView as GameViewType } from './GameView';
import { readPlayHash, setPlayHash, takeInviteFromUrl } from './invite';
import { findRecent } from './recent';
import type { SessionTarget } from './session';
import { Title } from './Title';
import { ValleyGate } from './title/ValleyGate';

// The game (Three.js, the renderer, the debug showcases) loads when a valley opens, not with the
// title, so the menu's entry chunk stays small. The debug hook still installs at load under ?debug.
if (DEBUG) {
  void Promise.all([import('./debug'), import('./GameView')]).then(([d, g]) =>
    d.installDebugHook(g.currentSession),
  );
}
takeInviteFromUrl();

/** ?debug&fixture=hamlet (=village, =winter, =raid, =grown, =town): one of the sim's own valleys (fixture.ts). */
const FIXTURE = DEBUG ? new URLSearchParams(location.search).get('fixture') : null;

function resumeTarget(): SessionTarget | null {
  const id = readPlayHash();
  const v = id ? findRecent(id) : undefined;
  if (!v) return null;
  return {
    valleyId: v.valleyId,
    seat: v.seat,
    token: v.token,
    mode: v.mode,
    ...(v.invite ? { invite: v.invite } : {}),
  };
}

/** Title screen or a valley. The valley id rides in the fragment so a reload resumes it. */
export function App() {
  const [play, setPlay] = useState<{ target: SessionTarget; invite: boolean } | null>(() => {
    const target = resumeTarget();
    return target ? { target, invite: false } : null;
  });

  // The game's chunk, fetched when the first valley opens.
  const [Game, setGame] = useState<typeof GameViewType | null>(null);
  useEffect(() => {
    if (!play || Game) return;
    void import('./GameView').then((m) => setGame(() => m.GameView));
  }, [play, Game]);

  // Set by the chapter card's "Found a new valley", so the title opens on a fresh seed.
  const [fresh, setFresh] = useState(false);

  // With a fixture, straight into a fresh copy of it. (It brings the whole sim, so it loads only when asked for.)
  useEffect(() => {
    if (play || !FIXTURE) return;
    void import('./fixture').then(async ({ createFixtureValley, FIXTURE_KINDS }) => {
      const kind = FIXTURE_KINDS.find((k) => k === FIXTURE);
      if (!kind) return;
      const v = await createFixtureValley('Thistlecombe', kind);
      setPlayHash(v.valleyId);
      setPlay({
        target: { valleyId: v.valleyId, seat: v.seat, token: v.token, mode: v.mode },
        invite: false,
      });
    });
  }, []);

  if (!play) {
    return (
      <Title
        fresh={fresh}
        onStart={(target, opts) => {
          setFresh(false);
          setPlayHash(target.valleyId);
          setPlay({ target, invite: opts?.invite ?? false });
        }}
      />
    );
  }
  if (!Game)
    return (
      <div class="viewport" aria-busy="true">
        <ValleyGate />
      </div>
    );
  return (
    <Game
      key={play.target.valleyId}
      target={play.target}
      openInvite={play.invite}
      onLeave={() => {
        setFresh(false);
        setPlayHash(null);
        setPlay(null);
      }}
      onNewValley={() => {
        setFresh(true);
        setPlayHash(null);
        setPlay(null);
      }}
      onMove={(target) => {
        setPlayHash(target.valleyId);
        setPlay({ target, invite: true });
      }}
    />
  );
}
