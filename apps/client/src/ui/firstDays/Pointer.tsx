// The pointer: a pin in the ground where the thing goes, or a named chip at the edge of the screen that flies there when
// it is out of sight; and then, for whoever is still looking, an outline and a paper label at the control the card is
// talking about (or the way to it). It comes with the ladder (./ladder.ts) and stays as long as the turn does, calling
// for a dozen seconds and then only standing there. Drawn again each frame, so that it follows the camera.
import { MAP_SIZE } from '@qoti/sim';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Session } from '../../app/session';
import type { RenderApi } from '../../render/api';
import { levelY } from '../../render/coords';
import { edgeChip, guideCopy, type Rect } from '../guide';
import { lookAt } from './camera';
import type { Tile } from './chalk';
import type { Turn } from './coach';

/** How long it calls before it only stands there. */
const CALL_MS = 12_000;

/** What is drawn this frame. */
interface Marks {
  /** An outline round a control, with a paper label beside it. */
  ui?: { id: string; box: Rect; label: string; below: boolean; lx: number };
  /** A ring on the ground and a pin above it, for a tile on screen. */
  pin?: { x: number; y: number };
  /** A paper chip at the screen edge, for a tile off screen. */
  chip?: { x: number; y: number; angle: number };
}

/** The control that sets the clock going, pointed at when there is nothing left to do but let it run. */
const PLAY = 'speed-1';

/** The controls to point at, the nearest thing first: a turn's own, or the clock's when it only wants time. */
export function targetsOf(turn: Turn, paused: boolean): string[] {
  if (turn.targets.length > 0) return turn.targets;
  return paused && turn.kind === 'wait' ? [PLAY] : [];
}

/** The paper label beside an outlined control: what it is to the task, in a word or three. */
export function labelFor(id: string, targets: readonly string[]): string {
  if (id === 'lens-hearth') return guideCopy.over.hearth;
  if (id === 'lens-ledger') return guideCopy.over.ledger;
  if (id === PLAY) return guideCopy.play;
  return id === targets[0] ? guideCopy.thisOne : guideCopy.inHere;
}

export function Pointer({
  session,
  turn,
  point,
  paused,
}: {
  session: Session;
  turn: Turn;
  /** The control is pointed at as well as the place. */
  point: boolean;
  paused: boolean;
}) {
  const [marks, setMarks] = useState<Marks>({});
  const [calling, setCalling] = useState(true);
  const chipRef = useRef<HTMLButtonElement>(null);
  const targets = point ? targetsOf(turn, paused) : [];
  const now = useRef({ targets, pin: turn.chalk?.pin });
  now.current = { targets, pin: turn.chalk?.pin };
  useEffect(() => {
    let frame = 0;
    const step = () => {
      frame = requestAnimationFrame(step);
      const r = chipRef.current?.getBoundingClientRect();
      const size = r && r.width > 0 ? { w: r.width, h: r.height } : { w: 150, h: 36 };
      const next = marksFor(session, now.current.targets, now.current.pin, size);
      setMarks((m) => (sameMarks(m, next) ? m : next));
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [session]);
  // It calls again each time it points at something new.
  const at = marks.ui?.id ?? '';
  useEffect(() => {
    setCalling(true);
    const t = setTimeout(() => setCalling(false), CALL_MS);
    return () => clearTimeout(t);
  }, [at]);
  const { ui, pin, chip } = marks;
  return (
    <div class={`guide-layer${calling ? ' calling' : ''}`}>
      {ui && (
        <>
          <span
            class="guide-outline"
            data-testid="guide-outline"
            data-target={ui.id}
            style={{ left: ui.box.x, top: ui.box.y, width: ui.box.w, height: ui.box.h }}
          />
          <span
            class={`guide-label ${ui.below ? 'below' : 'above'}`}
            data-testid="guide-label"
            style={{ left: ui.lx, top: ui.below ? ui.box.y + ui.box.h + 8 : ui.box.y - 8 }}
          >
            {ui.label}
          </span>
        </>
      )}
      {pin && (
        <>
          <span class="guide-ring" style={{ left: pin.x, top: pin.y }} />
          <span class="guide-pin" data-testid="guide-pin" style={{ left: pin.x, top: pin.y }}>
            <svg viewBox="0 0 20 28" aria-hidden="true">
              <path d="M10 27 C4 18 1 14 1 9.5 A9 9 0 0 1 19 9.5 C19 14 16 18 10 27 Z" />
              <circle cx="10" cy="9.5" r="3.4" />
            </svg>
          </span>
        </>
      )}
      {chip && (
        <button
          ref={chipRef}
          type="button"
          class="guide-chip"
          data-testid="guide-chip"
          style={{ left: chip.x, top: chip.y }}
          aria-label={guideCopy.takeMe}
          onClick={() => turn.chalk && lookAt(session, turn.chalk)}
        >
          <span class="guide-chip-caret" style={{ transform: `rotate(${chip.angle}rad)` }} aria-hidden="true">
            <svg viewBox="0 0 12 12">
              <path d="M2 2 L10 6 L2 10" />
            </svg>
          </span>
          {guideCopy.overHere}
        </button>
      )}
    </div>
  );
}

const PAD = 6;
/** What lies over the valley: the toolbar, the minimap, the corner buttons, the card and the columns. */
const BLOCKERS = [
  '.toolbar',
  '[data-testid="minimap"]',
  '.view-corner',
  '.table-corner',
  '.side.left > *',
  '.side.right > *',
  '.debug-overlay',
];

/** The first of the controls that is on screen, with its box. */
function onScreen(targets: readonly string[]): { id: string; r: DOMRect } | null {
  for (const id of targets) {
    const r = document.querySelector<HTMLElement>(`[data-testid="${id}"]`)?.getBoundingClientRect();
    if (r && r.width > 0 && r.height > 0) return { id, r };
  }
  return null;
}

/** What is drawn this frame: nothing at all while a letter, the Settings card or a dialog lies over the valley. */
function marksFor(
  session: Session,
  targets: readonly string[],
  tile: Tile | undefined,
  chipSize: { w: number; h: number },
): Marks {
  const out: Marks = {};
  if (document.querySelector('.modal-backdrop')) return out;
  const w = innerWidth;
  const h = innerHeight;
  const found = onScreen(targets);
  if (found) {
    const { id, r } = found;
    // Toolbar buttons sit low: the label stands above. Anything near the top: below.
    out.ui = {
      id,
      box: { x: r.left - PAD, y: r.top - PAD, w: r.width + PAD * 2, h: r.height + PAD * 2 },
      label: labelFor(id, targets),
      below: r.top < 140,
      lx: Math.min(w - 70, Math.max(70, r.left + r.width / 2)),
    };
  }
  const api = session.renderer as unknown as Partial<RenderApi> | null;
  if (!tile || !api?.project) return out;
  const x = Math.max(0, Math.min(MAP_SIZE - 1, tile[0]));
  const z = Math.max(0, Math.min(MAP_SIZE - 1, tile[1]));
  const p = api.project.call(api, x + 0.5, levelY(session.mirror.height(x, z)), z + 0.5);
  if (!p) return out;
  const top = document.querySelector('.topbar')?.getBoundingClientRect().bottom ?? 60;
  const frame: Rect = { x: 8, y: top + 8, w: w - 16, h: h - top - 16 };
  const blocked = blockedRects();
  const inside =
    p.onScreen &&
    p.x > frame.x + 20 &&
    p.x < frame.x + frame.w - 20 &&
    p.y > frame.y + 30 &&
    p.y < frame.y + frame.h - 10;
  const over = blocked.find((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
  if (inside && !over) out.pin = { x: p.x, y: p.y };
  else if (inside && over && over.y - chipSize.h - 12 > frame.y) {
    // On the screen, and under a tray: the chip stands on the tray's edge and points down at it.
    const half = chipSize.w / 2 + 8;
    const cx = Math.min(w - half, Math.max(half, p.x));
    out.chip = { x: cx, y: over.y - chipSize.h / 2 - 10, angle: Math.PI / 2 };
  } else out.chip = edgeChip(p, chipSize, frame, blocked);
  return out;
}

/** Where the chip may never sit, and where nobody can be seen. */
export function blockedRects(more: readonly string[] = []): Rect[] {
  const out: Rect[] = [];
  for (const el of document.querySelectorAll<HTMLElement>([...BLOCKERS, ...more].join(','))) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) out.push({ x: r.left, y: r.top, w: r.width, h: r.height });
  }
  return out;
}

function near(a: number | undefined, b: number | undefined): boolean {
  return a === b || (a !== undefined && b !== undefined && Math.abs(a - b) < 0.5);
}

function sameMarks(a: Marks, b: Marks): boolean {
  if (a.ui?.id !== b.ui?.id || !near(a.ui?.box.x, b.ui?.box.x) || !near(a.ui?.box.y, b.ui?.box.y))
    return false;
  if (!near(a.ui?.box.w, b.ui?.box.w)) return false;
  if (!near(a.pin?.x, b.pin?.x) || !near(a.pin?.y, b.pin?.y)) return false;
  if (!near(a.chip?.x, b.chip?.x) || !near(a.chip?.y, b.chip?.y)) return false;
  return Math.abs((a.chip?.angle ?? 0) - (b.chip?.angle ?? 0)) < 0.01;
}
