// P7I: the Village projects book (docs/build/cycle-p7i-projects.md), in P4A's schematic card style.
// The four projects, one at a time. Either seat starts one (Start picks the site with a ghost), either
// seat may call off what is under way, and the Hearth's half of the card calls the work days: the town
// turns out from 9 to 4 and the stage rises. The materials are the Ledger's: the haulers bring them
// to the site as to any building, and the stacks show here as they arrive.
import { content, type ProjectDef, type ProjectStage } from '@qoti/content';
import { nextWorkDay, WORK_FROM, WORK_TO, type BuildingView, type ProjectView } from '@qoti/sim';
import type { Session } from '../../app/session';
import type { Mirror } from '../../state/mirror';
import { dayDate, placeName, seatLabel } from '../format';
import { Glyph } from '../icons';
import { today } from '../seasons';
import { RANK_WORD, rankAtLeast } from '../village';
import { Frame, GoodChip, Heading, Meter } from './parts';
import { LaneTag } from './villageParts';
import './projects.css';

/** Where a project stands for this town, in the order the card checks them. */
export type ProjectStatus = 'done' | 'underway' | 'rank' | 'waiting' | 'busy' | 'open';

/** The project whose unlocks name this one (it waits for that one to be finished), if any. */
export function gateOf(id: string): ProjectDef | undefined {
  return content.projects.find((p) => p.unlocks?.includes(id));
}

/** The piece's own name, lowercase and without an article, for running text ("village sign"). */
export function pieceWord(def: ProjectDef): string {
  return (content.buildingById.get(def.building)?.name ?? def.name).toLowerCase();
}

export function projectStatus(m: Mirror, def: ProjectDef): ProjectStatus {
  if (m.projectsDone.value.some((d) => d.def === def.id)) return 'done';
  const active = m.project.value;
  if (active?.def === def.id) return 'underway';
  const rank = m.charter.value?.rank ?? m.town.value?.rank;
  if (!rankAtLeast(rank, def.rank)) return 'rank';
  const gate = gateOf(def.id);
  if (gate && !m.projectsDone.value.some((d) => d.def === gate.id)) return 'waiting';
  if (active) return 'busy';
  return 'open';
}

/** The stage's goods against what has reached the site: [good, in, asked]. */
export function stageGoods(stage: ProjectStage, site: BuildingView | undefined): [string, number, number][] {
  const left = new Map(site?.rt?.construction?.needs ?? []);
  return stage.goods.map(([g, qty]) => [g, Math.max(0, Math.min(qty, qty - (left.get(g) ?? 0))), qty]);
}

/** True when every good of the stage is at the site. */
export function materialsIn(goods: readonly [string, number, number][]): boolean {
  return goods.every(([, have, qty]) => have >= qty);
}

const clock = (hour: number) => `${hour > 12 ? hour - 12 : hour}`;
/** "9 to 4": the work day's hours, as the sim keeps them. */
export const WORK_HOURS = `${clock(WORK_FROM)} to ${clock(WORK_TO)}`;

/** The day a work day falls on, as a word: "today", "tomorrow", or the date ("Summer 4"). */
export function dayWord(day: number, now: number): string {
  if (day === now) return 'today';
  if (day === now + 1) return 'tomorrow';
  return dayDate(day);
}

/** What the work-day line says: called (when and who came) or what calling one would do. */
export function workDayLine(p: ProjectView, now: number, hour: number): string {
  if (p.workDay < 0)
    return `If called now, the work day falls on ${dayWord(nextWorkDay(now), now)}, ${WORK_HOURS}.`;
  const when = `Work day: ${dayWord(p.workDay, now)}, ${WORK_HOURS}`;
  if (p.workDay === now && hour >= WORK_FROM && hour < WORK_TO) {
    if (p.volunteers === 0) return `${when}. Nobody has turned out yet.`;
    return `${when}. ${p.volunteers === 1 ? 'One pair of hands has' : `${p.volunteers} pairs of hands have`} turned out.`;
  }
  return `${when}.`;
}

/** The additive field the sim may add (who loses hands if a day is called now); the panel reads it when there. */
type Losing = { losing?: [workplace: number, n: number][] };

/** "Volunteers come instead of going to work; ..." and, when the view says, which workplaces lose hands. */
export function giveUpLines(m: Mirror, p: ProjectView): string[] {
  const out = ['Volunteers come instead of going to work; no Food workplace loses more than half its hands.'];
  const losing = (p as ProjectView & Losing).losing;
  if (losing?.length) {
    const named = losing
      .map(([id, n]) => {
        const b = m.buildings.get(id);
        return b ? `${placeName(b)} (${n})` : null;
      })
      .filter(Boolean);
    if (named.length) out.push(`The day's hands come from: ${named.join(', ')}.`);
  }
  return out;
}

/** The stage's ask, and after a short-handed day the hands so far ("5 of 8 pairs of hands so far"). */
export function handsLine(asked: number, hands: number | undefined): string {
  return hands && hands > 0 ? `${hands} of ${asked} pairs of hands so far` : `${asked} pairs of hands`;
}

function Stages({
  def,
  stage,
  site,
  hands,
}: {
  def: ProjectDef;
  stage: number;
  site?: BuildingView;
  hands?: number;
}) {
  return (
    <ol class="proj-stages" data-testid="project-stages">
      {def.stages.map((s, i) => {
        const state = i < stage ? 'done' : i === stage && site ? 'now' : 'later';
        const goods =
          i === stage && site
            ? stageGoods(s, site)
            : s.goods.map(([g, q]): [string, number, number] => [g, 0, q]);
        return (
          <li key={s.name} class={`proj-stage ${state}`} data-testid={`stage-${i}`}>
            <span class="proj-mark" aria-hidden="true">
              {state === 'done' && <Glyph id="check" />}
            </span>
            <div class="proj-stage-body">
              <p class="proj-stage-name">
                {s.name}
                <span class="muted small"> · {handsLine(s.volunteers, state === 'now' ? hands : 0)}</span>
              </p>
              <span class="proj-goods">
                {goods.map(([g, have, qty]) =>
                  state === 'now' ? (
                    <GoodChip key={g} good={g} qty={have} of={qty} />
                  ) : (
                    <GoodChip key={g} good={g} qty={qty} />
                  ),
                )}
              </span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function Underway({ session, def, p }: { session: Session; def: ProjectDef; p: ProjectView }) {
  const m = session.mirror;
  void m.hamletRevision.value;
  const site = m.buildings.get(p.siteId);
  const stage = def.stages[p.stage];
  const goods = stage ? stageGoods(stage, site) : [];
  const ready = !!site && materialsIn(goods);
  const now = today(m.tick.value);
  const called = p.workDay >= 0;
  const by = called && p.calledBy >= 0 ? seatLabel(m.seats.value, p.calledBy, session.seat) : null;
  const callDay = () => session.submit({ t: 'project.workDay' });
  const callOff = () => {
    session.ui.dialog.value = {
      kind: 'confirm',
      text: 'Call it off? What was delivered goes back to the stores.',
      ok: 'Call it off',
      cancel: 'Keep going',
      resolve: (yes) => {
        if (yes) session.submit({ t: 'project.cancel' });
      },
    };
  };
  const started = seatLabel(m.seats.value, p.startedBy, session.seat);
  return (
    <div class="proj-body" data-testid={`project-underway-${def.id}`}>
      <p class="muted small">
        Marked out by {started}. Stage {Math.min(p.stage + 1, def.stages.length)} of {def.stages.length}.
      </p>
      <Meter
        value={p.stage / def.stages.length}
        note={`${p.stage} of ${def.stages.length} stages done`}
        tone="sage"
        testid="project-meter"
      />
      <Stages def={def} stage={p.stage} site={site} hands={p.hands} />
      <section class="proj-hearth" data-testid="project-hearth">
        <h5>
          <LaneTag lane="hearth" /> The Hearth calls the work days
        </h5>
        {!called && !ready && (
          <p class="small muted" data-testid="project-waiting">
            {stage?.name ?? 'This stage'} needs its materials first. The haulers are on it; the Ledger can
            hurry them.
          </p>
        )}
        {!called && ready && (
          <>
            <p class="small" data-testid="project-ready">
              The materials for {stage?.name.toLowerCase()} are in. {workDayLine(p, now, m.clock.value.hour)}
            </p>
            {giveUpLines(m, p).map((l) => (
              <p key={l} class="small muted" data-testid="project-giveup">
                {l}
              </p>
            ))}
          </>
        )}
        {called && (
          <p class="small" data-testid="project-called">
            {workDayLine(p, now, m.clock.value.hour)}
            {by ? ` Called by ${by}.` : ''}
          </p>
        )}
        <div class="row-actions">
          <button
            type="button"
            class="primary"
            data-testid="project-workday"
            disabled={!ready || called}
            onClick={callDay}
          >
            Call a work day
          </button>
        </div>
      </section>
      <div class="row-actions">
        <button type="button" class="link-button danger" data-testid="project-cancel" onClick={callOff}>
          Call it off
        </button>
      </div>
    </div>
  );
}

function Card({ session, def }: { session: Session; def: ProjectDef }) {
  const m = session.mirror;
  const status = projectStatus(m, def);
  const p = m.project.value;
  const gate = gateOf(def.id);
  const start = () => {
    session.ui.panel.value = null;
    session.tools?.select('project', def.id);
  };
  return (
    <li class={`proj-card ${status}`} data-testid={`project-${def.id}`} data-status={status}>
      <header class="proj-head">
        <h4>{def.name}</h4>
        <span class={`proj-badge ${status}`} data-testid={`project-badge-${def.id}`}>
          {status === 'done'
            ? 'Finished'
            : status === 'underway'
              ? 'Under way'
              : status === 'open' || status === 'busy'
                ? 'Open'
                : 'Not yet'}
        </span>
      </header>
      <p class="proj-blurb">{def.blurb}</p>
      <p class="proj-gives">
        <Glyph id="charm" /> <span>{def.gives}</span>
      </p>
      {status === 'underway' && p ? (
        <Underway session={session} def={def} p={p} />
      ) : (
        <>
          <Stages def={def} stage={status === 'done' ? def.stages.length : 0} />
          {status === 'rank' && (
            <p class="proj-note" data-testid={`project-note-${def.id}`}>
              At {RANK_WORD[def.rank]} rank.
            </p>
          )}
          {status === 'waiting' && gate && (
            <p class="proj-note" data-testid={`project-note-${def.id}`}>
              Waits for the {pieceWord(gate)}. Somebody has to go first.
            </p>
          )}
          {status === 'busy' && (
            <p class="proj-note" data-testid={`project-note-${def.id}`}>
              One at a time. This one waits its turn.
            </p>
          )}
          {status === 'open' && (
            <div class="row-actions">
              <button type="button" class="primary" data-testid={`project-start-${def.id}`} onClick={start}>
                Choose a site
              </button>
              {def.id === 'village-sign' && <span class="muted small">By the gate is traditional.</span>}
            </div>
          )}
          {status === 'done' && (
            <p class="proj-note" data-testid={`project-note-${def.id}`}>
              Built, and admired daily.
            </p>
          )}
        </>
      )}
    </li>
  );
}

/** The sign first (nothing gates it), then the three it opens, by id. */
const ORDER = [...content.projects].sort((a, b) => Number(!!gateOf(a.id)) - Number(!!gateOf(b.id)));

/** The Projects book: the four projects of the Village, one under way at most. */
export function ProjectsPanel({ session }: { session: Session }) {
  const m = session.mirror;
  void m.project.value;
  void m.projectsDone.value;
  const close = () => (session.ui.panel.value = null);
  return (
    <Frame
      id="projects"
      class="book-panel projects"
      icon="project"
      kicker="Done together"
      title="Village projects"
      onClose={close}
    >
      <p class="proj-lede" data-testid="projects-lede">
        Something big, one at a time. Either of you starts it and picks the site; the Ledger&apos;s haulers
        bring the materials; the Hearth calls the work days, and the village turns out.
      </p>
      <Heading>What the town could build</Heading>
      <ul class="proj-list">
        {ORDER.map((def) => (
          <Card key={def.id} session={session} def={def} />
        ))}
      </ul>
    </Frame>
  );
}
