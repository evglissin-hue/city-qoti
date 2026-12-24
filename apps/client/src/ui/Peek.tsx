// The peek card. After the pointer rests on a building or a resident (the inspect tool's
// hover) a small paper card by the pointer says what it is at a glance: the header line, the status
// chip and two or three rows. No buttons, so it never takes the pointer. It goes when the pointer
// moves on, a key is pressed, the wheel turns or a tool is chosen.
// A sign over a building says what it means and what would mend it (any idle tool), a merged
// group of signs lists its buildings, and the ground answers too: a road, a lot, a field, water, a
// tree, a piece or a note (the inspect tool).
import { content } from '@qoti/content';
import { storageOf, type BuildingDetail } from '@qoti/sim';
import { useEffect, useRef } from 'preact/hooks';
import { STATUS_ICONS } from '../render/icons';
import { stagedCustomDoing } from '../render/customPoses';
import { stagedLeisureDoing } from '../render/leisurePoses';
import type { Session } from '../app/session';
import { Glyph } from './icons';
import { MOOD_WORD } from './hamlet';
import { placeName } from './format';
import { Remembered } from './memories/Remembered';
import { lookInput } from '../render/lookInput';
import { Portrait } from './Portrait';
import { buildingStatus, signTitle } from './panels/BuildingInspector';
import { kindWord } from './panels/buildingWords';
import { chipWords, kindGlyph } from './panels/cardWords';
import { Count, GlyphRow, HandFigs, MiniBar, Pips, StatusChip, useInspect } from './panels/parts';
import { clearPeek, peek } from './peekState';
import { peekWords, type PeekWords } from './peekWords';
import { signTroubles, specificLine, troubleRank, type SignTrouble } from './signWords';
import './peek.css';

export function Peek({ session }: { session: Session }) {
  const target = peek.value;
  useEffect(() => {
    if (!target) return;
    const off = () => clearPeek();
    document.addEventListener('keydown', off, true);
    document.addEventListener('wheel', off, { capture: true, passive: true });
    return () => {
      document.removeEventListener('keydown', off, true);
      document.removeEventListener('wheel', off, true);
    };
  }, [target?.kind, target?.id]);
  if (!target) return null;
  const m = session.mirror;
  void m.weather.value;
  void m.villageRevision.value;
  void m.revision.value;
  void m.hamletRevision.value;
  const sel = session.ui.selection.value;
  // The open card already says it: no peek over the thing the card is about.
  if (
    sel &&
    (sel.kind === 'building' || sel.kind === 'resident') &&
    sel.kind === target.kind &&
    sel.id === target.id
  )
    return null;
  const sign = target.kind === 'sign';
  const width = sign ? 280 : 250;
  const w = typeof window === 'undefined' ? 1366 : window.innerWidth;
  const h = typeof window === 'undefined' ? 768 : window.innerHeight;
  const left = target.x + 18 + width > w - 8 ? Math.max(8, target.x - 18 - width) : target.x + 18;
  // Below and right of the pointer; near the foot of the screen it sits above the pointer instead,
  // so it is never under the pointer and never off the edge.
  const tall = sign ? 190 : 170;
  const top = target.y + 18 + tall > h - 8 ? Math.max(8, target.y - 14 - tall) : target.y + 18;
  let body;
  if (target.kind === 'building') body = <BuildingPeek session={session} id={target.id} />;
  else if (target.kind === 'resident') body = <ResidentPeek session={session} id={target.id} />;
  else if (target.kind === 'sign') {
    if (!target.group?.some((id) => m.buildings.has(id)) && !m.buildings.has(target.id)) return null;
    body =
      target.group && target.group.length > 1 ? (
        <SignGroupPeek session={session} ids={target.group} />
      ) : (
        <SignPeek session={session} id={target.id} />
      );
  } else {
    const words = peekWords(m, target.kind, target.id, session.seat);
    if (!words) return null;
    body = <GroundPeek words={words} />;
  }
  // Something happened at what the pointer rests on: the hover tells it, and the card has the rest.
  const kept = target.kind === 'building' || target.kind === 'decor' ? target.id : 0;
  return (
    <div
      class={`panel peek-card ${sign ? 'peek-sign' : ''}`}
      role="status"
      data-testid="peek-card"
      data-peek={`${target.kind}:${target.id}`}
      style={{ left: `${left}px`, top: `${top}px`, width: `${width}px` }}
    >
      {body}
      {kept > 0 && <Remembered session={session} id={kept} />}
    </div>
  );
}

/** The sign's own picture (the status atlas the sign over the roof is drawn from), small. */
export function SignBadge({ icon, size = 26 }: { icon: number; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    const paint = STATUS_ICONS[icon];
    const g = c?.getContext?.('2d');
    if (!c || !paint || !g) return;
    const px = size * Math.min(3, Math.max(1, window.devicePixelRatio || 1));
    c.width = px;
    c.height = px;
    g.clearRect(0, 0, px, px);
    g.save();
    g.scale(px / 128, px / 128);
    paint(g);
    g.restore();
  }, [icon, size]);
  return (
    <canvas
      ref={ref}
      class="sign-badge"
      aria-hidden="true"
      data-icon={icon}
      style={{ width: `${size}px`, height: `${size}px` }}
    />
  );
}

/**
 * One building's sign: its picture and name, the trouble in its short words, the sim's own
 * line about it once the worker answers (ask on hover), and one line of what to do.
 */
function SignPeek({ session, id }: { session: Session; id: number }) {
  const m = session.mirror;
  const b = m.buildings.get(id);
  const detail = useInspect<BuildingDetail>(
    (k, i) => session.inspect(k, i),
    'building',
    id,
    b?.rt?.status ?? 0,
  );
  if (!b) return null;
  const troubles = signTroubles(b);
  const top = troubles[0];
  if (!top) return <BuildingPeek session={session} id={id} />;
  const more = troubles.slice(1, 3);
  const specific = specificLine(detail?.status, top);
  return (
    <>
      <div class="peek-head">
        <SignBadge icon={top.icon} />
        <b>{signTitle(b) ?? placeName(b)}</b>
      </div>
      <StatusChip tone="trouble" glyph="bell" text={top.words} />
      {specific && (
        <p class="peek-line" data-testid="peek-specific">
          {specific}
        </p>
      )}
      <p class="peek-fix" data-testid="peek-fix">
        {top.fix}
      </p>
      {more.length > 0 && <p class="peek-also">Also: {more.map((t) => t.words.toLowerCase()).join('; ')}.</p>}
    </>
  );
}

/** A sign standing for several buildings: up to four, most pressing first, and how many more. */
function SignGroupPeek({ session, ids }: { session: Session; ids: number[] }) {
  const m = session.mirror;
  const rows: { id: number; name: string; t: SignTrouble }[] = [];
  const order = ids
    .map((id, at) => ({ id, at, b: m.buildings.get(id) }))
    .filter((r) => r.b && signTroubles(r.b).length > 0)
    .sort((a, c) => troubleRank(a.b!) - troubleRank(c.b!) || a.at - c.at);
  for (const r of order)
    rows.push({ id: r.id, name: signTitle(r.b!) ?? placeName(r.b!), t: signTroubles(r.b!)[0]! });
  if (rows.length === 0) return null;
  if (rows.length === 1) return <SignPeek session={session} id={rows[0]!.id} />;
  const shown = rows.slice(0, 4);
  const left = rows.length - shown.length;
  return (
    <>
      <div class="peek-head">
        <SignBadge icon={shown[0]!.t.icon} />
        <b>{rows.length} places want a hand</b>
      </div>
      <ul class="peek-signs">
        {shown.map((r) => (
          <li key={r.id}>
            <SignBadge icon={r.t.icon} size={18} />
            <span>
              <b>{r.name}</b> {r.t.words.toLowerCase()}
            </span>
          </li>
        ))}
      </ul>
      {left > 0 && <p class="peek-also">And {left} more nearby.</p>}
      <p class="peek-fix">
        {rows.every((r) => r.t.bit === rows[0]!.t.bit)
          ? rows[0]!.t.fix
          : 'Rest on one of them for what would mend it.'}
      </p>
    </>
  );
}

/** The ground and the small things on it: a heading and a line or two. */
function GroundPeek({ words }: { words: PeekWords }) {
  return (
    <>
      <div class="peek-head">
        <Glyph id={words.glyph} class="head-icon" />
        <b>{words.title}</b>
      </div>
      {words.lines.map((l, i) => (
        <p key={i} class={i === 0 ? 'peek-line' : 'peek-line quiet'}>
          {l}
        </p>
      ))}
    </>
  );
}

function BuildingPeek({ session, id }: { session: Session; id: number }) {
  const m = session.mirror;
  const b = m.buildings.get(id);
  if (!b) return null;
  const def = content.buildingById.get(b.def);
  const rt = b.rt;
  const read = buildingStatus(session, b);
  const biz = m.businesses.get(id);
  const site = b.stage === 'construction' && rt?.construction;
  const level = biz?.trade ? biz.level : undefined;
  const kind = site ? null : kindWord(def, b.trade);
  const stored = rt ? rt.store.reduce((n, [, q]) => n + q, 0) : 0;
  const room = storageOf(b);
  return (
    <>
      <div class="peek-head">
        <Glyph id={kindGlyph(def, b.trade)} class="head-icon" />
        <b>{signTitle(b) ?? placeName(b)}</b>
        {level !== undefined && <Pips on={level} max={3} />}
      </div>
      {read && <StatusChip tone={read.tone} text={read.text} />}
      {!site && kind && <span class="peek-kind">{kind}</span>}
      {site && rt?.construction && (
        <GlyphRow glyph="building" label="Built so far">
          <MiniBar value={rt.construction.progress} tone="ochre" />
          <Count n={Math.round(rt.construction.progress * 100)} />%
        </GlyphRow>
      )}
      {!site && rt && rt.jobs > 0 && (
        <GlyphRow glyph="people" label="Workers">
          <HandFigs jobs={rt.jobs} filled={rt.workers} present={rt.present} workers={[]} />
          <Count n={rt.workers} of={rt.jobs} />
        </GlyphRow>
      )}
      {!site && rt && !!def?.storage && (
        <GlyphRow glyph="stores" label="In store">
          <MiniBar value={stored / Math.max(1, room)} tone="river" />
          <Count n={stored} of={room} />
        </GlyphRow>
      )}
      {!site && rt && !def?.storage && rt.jobs > 0 && rt.progress > 0 && (
        <GlyphRow glyph="clock" label="This batch">
          <MiniBar value={rt.progress} tone="sage" />
        </GlyphRow>
      )}
    </>
  );
}

function ResidentPeek({ session, id }: { session: Session; id: number }) {
  const m = session.mirror;
  const r = m.residents.get(id);
  if (!r) return null;
  const job = r.jobId ? m.buildings.get(r.jobId) : undefined;
  const band = r.moodBand;
  // What anyone can see them doing (fishing, the ducks, the field by the season).
  const doing = stagedCustomDoing(id) ?? stagedLeisureDoing(m, id);
  return (
    <div class="peek-person">
      <Portrait who={lookInput(m, r)} size={40} mood={band} />
      <div>
        <div class="peek-head">
          <b>
            {r.given} {r.family}
          </b>
        </div>
        <StatusChip
          tone={band <= 1 ? 'trouble' : band === 2 ? 'quiet' : 'ok'}
          glyph="smile"
          text={chipWords(MOOD_WORD[band] ?? '')}
        />
        {job && (
          <div class="peek-job">
            <Glyph id={kindGlyph(content.buildingById.get(job.def), job.trade)} />
            <span>{placeName(job)}</span>
          </div>
        )}
        {doing && (
          <div class="peek-job" data-testid="peek-doing">
            <Glyph id="clock" />
            <span>{doing}</span>
          </div>
        )}
      </div>
    </div>
  );
}
