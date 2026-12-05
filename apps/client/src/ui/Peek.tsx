// P4A: the peek card. After the pointer rests on a building or a resident (the inspect tool's
// hover) a small paper card by the pointer says what it is at a glance: the header line, the status
// chip and two or three rows. No buttons, so it never takes the pointer. It goes when the pointer
// moves on, a key is pressed, the wheel turns or a tool is chosen.
import { content } from '@qoti/content';
import { storageOf } from '@qoti/sim';
import { useEffect } from 'preact/hooks';
import type { Session } from '../app/session';
import { Glyph } from './icons';
import { MOOD_WORD } from './hamlet';
import { placeName } from './format';
import { Portrait } from './Portrait';
import { buildingStatus, signTitle } from './panels/BuildingInspector';
import { kindWord } from './panels/buildingWords';
import { chipWords, kindGlyph } from './panels/cardWords';
import { Count, GlyphRow, HandFigs, MiniBar, Pips, StatusChip } from './panels/parts';
import { clearPeek, peek } from './peekState';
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
  const w = typeof window === 'undefined' ? 1366 : window.innerWidth;
  const h = typeof window === 'undefined' ? 768 : window.innerHeight;
  const left = target.x + 18 + 250 > w - 8 ? Math.max(8, target.x - 18 - 250) : target.x + 18;
  const top = Math.max(8, Math.min(target.y + 18, h - 170));
  const body =
    target.kind === 'building' ? (
      <BuildingPeek session={session} id={target.id} />
    ) : (
      <ResidentPeek session={session} id={target.id} />
    );
  if (!body) return null;
  return (
    <div
      class="panel peek-card"
      role="status"
      data-testid="peek-card"
      data-peek={`${target.kind}:${target.id}`}
      style={{ left: `${left}px`, top: `${top}px` }}
    >
      {body}
    </div>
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
  return (
    <div class="peek-person">
      <Portrait species={r.species} look={r.look} stage={r.stage} size={40} mood={band} />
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
      </div>
    </div>
  );
}
