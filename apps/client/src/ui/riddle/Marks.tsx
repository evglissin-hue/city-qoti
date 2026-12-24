// Where a riddle's clues lie in the valley, seen only from close by: a pencil eye on a scrap of paper,
// over the grass by the well or the door of the place with something in its book. What is on the ground is
// picked up here and read here; what is in a building or a place is found by opening its card. The marks
// are DOM over the canvas, placed by a loop that runs only while there is something left to find and
// moves nothing while the camera rests (as ui/GapTags.tsx does).
import { content } from '@qoti/content';
import type { Riddle, RiddleClue } from '@qoti/sim';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Session } from '../../app/session';
import type { RenderApi } from '../../render/api';
import { levelY } from '../../render/coords';
import type { Mirror } from '../../state/mirror';
import { SlipEye } from './ClueSlip';
import { findClue, justOpened, liveRiddle, tileSpot, unfound } from './riddleState';
import './marks.css';

/** How close the camera must be for a mark to be seen, and where it begins to fade in (tiles). */
const SEEN = 34;
const CLEAR = 24;

type Project = (x: number, y: number, z: number) => { x: number; y: number; onScreen: boolean } | null;
interface Env {
  camera: {
    position: { distanceTo(v: unknown): number };
    matrixWorldInverse?: { elements: ArrayLike<number> };
  };
  focus: { x: number; z: number };
}

/** The spot a clue is marked at, or null for one that lies in a book. */
export function markSpot(m: Mirror, c: RiddleClue): { x: number; z: number } | null {
  const ref = c.ref;
  if (!ref) return null;
  if (ref.kind === 'tile') return tileSpot(ref.tile);
  if (ref.kind === 'building') {
    const b = m.buildings.get(ref.id);
    const size = b ? (content.buildingById.get(b.def)?.size ?? [1, 1]) : null;
    if (!b || !size) return null;
    const [w, d] = b.rot % 2 === 0 ? size : [size[1], size[0]];
    return { x: b.x + w / 2, z: b.z + d / 2 };
  }
  if (ref.kind === 'place') {
    const p = m.places.get(ref.id);
    return p ? tileSpot(p.tile) : null;
  }
  if (ref.kind === 'resident') {
    const r = m.residents.get(ref.id);
    const home = r ? m.buildings.get(r.homeId) : undefined;
    return home ? { x: home.x + 1, z: home.z + 1 } : null;
  }
  return null;
}

export function RiddleMarks({ session }: { session: Session }) {
  const m = session.mirror;
  const riddle = liveRiddle(session);
  void m.revision.value;
  void m.placesRevision.value;
  const [read, setRead] = useState<number | null>(null);
  const shown = riddle
    ? riddle.clues.filter(
        (c) =>
          markSpot(m, c) &&
          (unfound(session, riddle).some((u) => u.id === c.id) ||
            (read === c.id && justOpened(session, riddle, c))),
      )
    : [];
  const live = shown.length > 0;
  const list = useRef(shown);
  list.current = shown;
  const refs = useRef(new Map<number, HTMLElement>());
  useEffect(() => {
    if (!live) return;
    let frame = 0;
    const was = new Float64Array(20).fill(NaN);
    let wasFor: unknown = null;
    const step = () => {
      frame = requestAnimationFrame(step);
      const api = session.renderer as unknown as Partial<RenderApi> | null;
      const project = api?.project?.bind(api) as Project | undefined;
      const env = (session.renderer as unknown as { env?: Env } | null)?.env;
      if (!project || !env) return;
      const view = env.camera.matrixWorldInverse?.elements;
      let still = wasFor === list.current;
      wasFor = list.current;
      for (let i = 0; i < 16; i++) {
        const v = view?.[i] ?? 0;
        if (was[i] !== v) {
          was[i] = v;
          still = false;
        }
      }
      if (was[16] !== innerWidth || was[17] !== innerHeight) still = false;
      was[16] = innerWidth;
      was[17] = innerHeight;
      if (still) return;
      const far = env.camera.position.distanceTo(env.focus);
      const near = Math.max(0, Math.min(1, (SEEN - far) / (SEEN - CLEAR)));
      // Clues on one tile stand side by side.
      const beside = new Map<string, number>();
      for (const c of list.current) {
        const el = refs.current.get(c.id);
        const spot = markSpot(m, c);
        if (!el || !spot) continue;
        const key = `${spot.x},${spot.z}`;
        const n = beside.get(key) ?? 0;
        beside.set(key, n + 1);
        const y =
          levelY(m.height(Math.floor(spot.x), Math.floor(spot.z))) + (c.ref?.kind === 'tile' ? 0.1 : 0.9);
        const p = near > 0 ? project(spot.x, y, spot.z) : null;
        if (!p || !p.onScreen) {
          if (el.style.visibility !== 'hidden') el.style.visibility = 'hidden';
          continue;
        }
        el.style.visibility = 'visible';
        el.style.opacity = near.toFixed(2);
        el.style.transform = `translate3d(${(p.x + n * 34).toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`;
      }
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [session, m, live]);
  if (!live || !riddle) return null;
  return (
    <div class="riddle-marks" data-testid="riddle-marks">
      {shown.map((c) => (
        <span
          key={c.id}
          class="riddle-anchor"
          style={{ visibility: 'hidden' }}
          ref={(el) => {
            if (el) refs.current.set(c.id, el);
            else refs.current.delete(c.id);
          }}
        >
          <Mark
            session={session}
            riddle={riddle}
            clue={c}
            open={read === c.id}
            onOpen={(v) => setRead(v ? c.id : null)}
          />
        </span>
      ))}
    </div>
  );
}

function Mark({
  session,
  riddle,
  clue,
  open,
  onOpen,
}: {
  session: Session;
  riddle: Riddle;
  clue: RiddleClue;
  open: boolean;
  onOpen: (v: boolean) => void;
}) {
  const ref = clue.ref!;
  if (open && clue.found)
    return (
      <div class={`riddle-found ${clue.half}`} role="status" data-testid={`riddle-found-${clue.id}`}>
        <p>{clue.text}</p>
        <button type="button" onClick={() => onOpen(false)}>
          Pinned up
        </button>
      </div>
    );
  const look = () => {
    if (ref.kind === 'tile' || ref.kind === 'resident') {
      findClue(session, riddle, clue);
      onOpen(true);
      return;
    }
    if (ref.kind === 'building') session.ui.selection.value = { kind: 'building', id: ref.id };
    if (ref.kind === 'place') session.ui.selection.value = { kind: 'place', id: ref.id };
  };
  const says =
    ref.kind === 'tile' || ref.kind === 'resident' ? 'Look closer' : 'There is something in the book here';
  return (
    <button
      type="button"
      class="riddle-mark"
      title={says}
      aria-label={says}
      data-testid={`riddle-mark-${clue.id}`}
      onClick={look}
    >
      <SlipEye />
    </button>
  );
}
