import { ResidentSeasonLines } from './seasonParts';
import { content } from '@qoti/content';
import { NEED_IDS, NEED_WEIGHTS, type ResidentDetail } from '@qoti/sim';
import { useState } from 'preact/hooks';
import type { Session } from '../../app/session';
import { buildingName, coins, dayDate, placeName } from '../format';
import { HISTORY_WORD, MOOD_LINE, MOOD_WORD, NEED_LABEL, STAGE_WORD, TIER_WORD } from '../hamlet';
import { lettersOf, stepWord } from '../letters';
import { openLetter } from './StoryLetter';
import { Day, STOP_GLYPH } from './Day';
import { stopWalk, toggleWalk, walkUi } from '../../app/walk';
import { stagedBandDoing } from '../../render/bandstandPoses';
import { stagedCustomDoing } from '../../render/customPoses';
import { stagedMusicianDoing } from '../../render/musicianPoses';
import { stagedLeisureDoing } from '../../render/leisurePoses';
import { nextStop } from './walkWords';
import { Thread } from './Thread';
import { Glyph } from '../icons';
import { lookInput } from '../../render/lookInput';
import { Portrait } from '../Portrait';
import { ResidentMasterLines } from './masterLines';
import { chipWords, kindGlyph } from './cardWords';
import {
  Empty,
  Frame,
  GlyphButton,
  GlyphRow,
  Hearts,
  Heading,
  MiniBar,
  More,
  StatusChip,
  Tip,
  useInspect,
  Count,
} from './parts';

type Tab = 'today' | 'story';

/** A need's glyph on the small meters. */
const NEED_GLYPH: Record<string, string> = {
  food: 'good:bread',
  water: 'pond',
  shelter: 'home',
  belonging: 'heart',
  beauty: 'flowers',
  goods: 'cart',
  social: 'people',
  health: 'charm',
  education: 'books',
  evenings: 'lantern',
};

/**
 * Who a resident is, as a schematic card: portrait and name, a mood chip, mood and needs as
 * small bars, home and work as chips, the wish with its star. Coarse facts come from the Mirror at
 * once; mood, needs, friends and history arrive from the worker's inspect. The story tab keeps its
 * words (it is a story); the rest wait in tooltips and the fold.
 */
export function ResidentInspector({ session, id }: { session: Session; id: number }) {
  const m = session.mirror;
  void m.hamletRevision.value;
  const [tab, setTab] = useState<Tab>('today');
  const detail = useInspect<ResidentDetail>(
    (k, i) => session.inspect(k, i),
    'resident',
    id,
    m.hamletRevision.value,
  );
  const r = detail?.r ?? m.residents.get(id);
  if (!r) return null;
  const species = content.speciesById.get(r.species);
  const household = m.households.get(r.householdId);
  const home = m.buildings.get(r.homeId);
  const job = r.jobId ? m.buildings.get(r.jobId) : undefined;
  const jobDef = job ? content.buildingById.get(job.def) : undefined;
  const following = session.ui.following.value === id;
  const wish = detail?.wish ?? (r.wishId ? m.wishes.get(r.wishId) : undefined);
  const close = () => (session.ui.selection.value = null);
  const goTo = (buildingId: number) => {
    const b = m.buildings.get(buildingId);
    if (!b) return;
    session.ui.selection.value = { kind: 'building', id: b.id };
    session.render?.focus(b.x, b.z);
  };
  const walking = walkUi.value?.id === id;
  const follow = () => {
    // A follow takes over from a walk where the camera stands.
    if (walkUi.value) stopWalk(session, false);
    const next = following && !walking ? null : id;
    session.ui.following.value = next;
    session.render?.follow?.(next);
  };
  // Where they are going next on tonight's round, as one small line.
  const next = detail ? nextStop(detail.round, !!detail.roundEarlier, m.clock.value.hour) : null;
  // A musician the sim has at home is out playing, as far as anyone can see.
  // And one in the bandstand's band, or stopped to listen to it.
  // And the things people do (fishing, the ducks, the field by the season, a picnic's tune).
  const doing =
    stagedBandDoing(id) ??
    stagedMusicianDoing(id) ??
    stagedCustomDoing(id) ??
    stagedLeisureDoing(m, id, detail?.doing) ??
    detail?.doing;
  const ageLine = [
    species?.name ?? r.species,
    STAGE_WORD[r.stage] ?? r.stage,
    detail ? `${detail.age.years} ${detail.age.years === 1 ? 'year' : 'years'}` : null,
  ]
    .filter(Boolean)
    .join(', ');
  const band = r.moodBand;
  const moodTone = band <= 1 ? 'trouble' : band === 2 ? 'quiet' : 'ok';
  const traits = r.traits.map((t) => content.traitById.get(t)?.name ?? t);
  const moodTip = MOOD_LINE[band];
  const tp = detail?.tierProgress;
  const shownNeeds = detail ? detail.needs.filter(([need, value]) => needShown(need, value)) : [];
  // The weakest need in words, so the row of small meters is not a riddle.
  const weakest = shownNeeds.reduce<[string, number] | null>(
    (lo, n) => (lo === null || n[1] < lo[1] ? [n[0], n[1]] : lo),
    null,
  );
  const lowest = weakest && weakest[1] < 60 ? (NEED_LABEL[weakest[0]] ?? weakest[0]).toLowerCase() : null;

  return (
    <Frame
      id="resident-inspector"
      class="inspector-panel resident"
      glyph="person"
      kicker={ageLine}
      title={`${r.given} ${r.family}`}
      onClose={close}
    >
      <div class="resident-top">
        <Portrait who={lookInput(m, r)} size={60} mood={band} />
        <div class="resident-facts">
          <div class="chip-row">
            <span data-testid="mood-word" class={`band-${band}`}>
              <StatusChip
                tone={moodTone}
                glyph="smile"
                text={MOOD_WORD[band] ?? ''}
                tip={`${MOOD_WORD[band]}. ${MOOD_LINE[band]}`}
              />
            </span>
            {doing && <StatusChip tone="quiet" glyph="clock" text={chipWords(doing)} tip={doing} />}
          </div>
          <div class="chip-row">
            {home ? (
              <Tip text={`Home: ${buildingName(home.def)}`}>
                <button type="button" class="place-chip" onClick={() => goTo(home.id)}>
                  <Glyph id="home" />
                  <span>{buildingName(home.def)}</span>
                </button>
              </Tip>
            ) : (
              <Tip text="Looking for somewhere">
                <span class="place-chip idle">
                  <Glyph id="home" />
                  <span>None yet</span>
                </span>
              </Tip>
            )}
            {job ? (
              <Tip text={`Work: ${placeName(job)}`}>
                <button type="button" class="place-chip" onClick={() => goTo(job.id)}>
                  <Glyph id={kindGlyph(jobDef, job.trade)} />
                  <span>{placeName(job)}</span>
                </button>
              </Tip>
            ) : (
              <Tip text={r.stage === 'child' ? 'Too busy being small' : 'Between jobs'}>
                <span class="place-chip idle">
                  <Glyph id="trade" />
                  <span>{r.stage === 'child' ? 'At play' : 'No job'}</span>
                </span>
              </Tip>
            )}
          </div>
        </div>
      </div>

      <GlyphRow glyph="smile" label="Mood" tip={moodTip} testid="mood-row">
        <MiniBar value={(detail?.mood ?? 0) / 100} tone="rose" />
        {detail && <Count n={detail.mood} />}
      </GlyphRow>
      {shownNeeds.length > 0 && (
        <div class="needs-row labeled" data-testid="needs-row">
          <span class="row-label">
            Needs
            {lowest && <span class="row-note"> (lowest: {lowest})</span>}
          </span>
          {shownNeeds.map(([need, value]) => (
            <Tip key={need} text={`${NEED_LABEL[need] ?? need} ${Math.round(value)}`} focusable>
              <span class="need-meter">
                <Glyph id={NEED_GLYPH[need] ?? 'needs'} />
                <MiniBar value={value / 100} tone={value < 35 ? 'warn' : 'sage'} />
              </span>
            </Tip>
          ))}
        </div>
      )}
      {(r.tier !== 'settler' || tp) && (
        <GlyphRow
          glyph="rank"
          label={
            tp && tp.needed > 0
              ? `${TIER_WORD[r.tier] ?? r.tier}, to ${TIER_WORD[tp.next] ?? tp.next}`
              : (TIER_WORD[r.tier] ?? r.tier)
          }
          testid="resident-tier"
          tip={`Living as ${TIER_WORD[r.tier] ?? r.tier}${
            tp && tp.days > 0
              ? ` (${tp.days} of ${tp.needed} days toward ${TIER_WORD[tp.next] ?? tp.next})`
              : ''
          }`}
        >
          <MiniBar value={tp && tp.needed > 0 ? tp.days / tp.needed : 1} tone="sage" />
          {tp && tp.needed > 0 && <Count n={tp.days} of={tp.needed} unit="days" />}
        </GlyphRow>
      )}
      <div class="chip-row">
        {detail?.savings !== undefined && (
          <Tip text="Family savings" focusable>
            <span class="meta-chip">
              <Glyph id="coin" />
              <span class="meta-word">Savings</span>
              {coins(detail.savings)}
            </span>
          </Tip>
        )}
        <Tip text="Fondness for the town" focusable>
          <span class="meta-chip bond-chip">
            <span class="meta-word">Fondness</span>
            <Hearts level={r.bond} />
          </span>
        </Tip>
        {traits.length > 0 && (
          <Tip text="Their ways (the fold says more)" focusable>
            <span class="meta-chip">
              <Glyph id="charm" />
              {traits.join(', ')}
            </span>
          </Tip>
        )}
      </div>

      {wish && (
        <div class="wish-chip" data-testid="resident-wish">
          <Tip text={wish.text} focusable>
            <span class="wish-line">
              <Glyph id="wishes" class="wish-star" />
              <span>{wish.text}</span>
            </span>
          </Tip>
          {wish.area && (
            <GlyphButton
              glyph="compass"
              label="Show me where"
              onClick={() => {
                session.ui.wishFocus.value = wish.id;
                session.render?.highlight?.({ ...wish.area!, tone: wish.lane });
                session.render?.focus(wish.area!.x, wish.area!.z);
              }}
            />
          )}
        </div>
      )}

      <Thread session={session} subject={{ kind: 'resident', id }} routeWhen="hover" />

      {detail && <Day session={session} detail={detail} />}

      {detail?.story && <StoryThread session={session} detail={detail} />}

      {next && (
        <div class="walk-next" data-testid="walk-next">
          <Glyph id={STOP_GLYPH[next.kind] ?? 'lantern'} />
          <span>
            Next: <b>{next.name}</b>
          </span>
        </div>
      )}

      <div class="panel-actions glyph-actions">
        <GlyphButton
          glyph="eye"
          label={
            following && !walking
              ? 'Following. The camera keeps them in view'
              : 'Follow: the camera keeps them in view'
          }
          testid="follow"
          word={following && !walking ? 'Following' : 'Follow'}
          pressed={following && !walking}
          onClick={follow}
        />
        <GlyphButton
          glyph="path"
          label={
            walking
              ? 'Walking with them. Any key or a touch on the valley gives your view back'
              : 'Walk with them: down at street level, along their way'
          }
          testid="walk"
          word={walking ? 'Walking' : 'Walk with them'}
          pressed={walking}
          onClick={() => toggleWalk(session, id)}
        />
      </div>

      <div class="tabs glyph-tabs" role="tablist">
        <Tip text="Feelings">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'today'}
            aria-label="Feelings"
            class={tab === 'today' ? 'active' : ''}
            onClick={() => setTab('today')}
          >
            <Glyph id="smile" />
            <span class="button-word">Feelings</span>
          </button>
        </Tip>
        <Tip text="Their story">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'story'}
            aria-label="Their story"
            class={tab === 'story' ? 'active' : ''}
            data-testid="resident-story-tab"
            onClick={() => setTab('story')}
          >
            <Glyph id="chronicle" />
            <span class="button-word">Story</span>
          </button>
        </Tip>
      </div>

      {tab === 'today' ? (
        <div class="tab-body">
          {!detail && <Empty>Asking around...</Empty>}
          <More>
            {doing && <p class="doing">{doing}</p>}
            {detail && <ResidentMasterLines session={session} detail={detail} />}
            {detail && <ResidentSeasonLines detail={detail} />}
            <dl class="facts">
              <div>
                <dt>Household</dt>
                <dd>{household ? `The ${household.family} family` : r.family}</dd>
              </div>
              {detail?.partner && (
                <div data-testid="resident-partner">
                  <dt>{detail.partner.married ? 'Married to' : 'Sweet on'}</dt>
                  <dd>
                    <button
                      type="button"
                      class="link"
                      onClick={() =>
                        (session.ui.selection.value = { kind: 'resident', id: detail.partner!.id })
                      }
                    >
                      {detail.partner.name}
                    </button>
                  </dd>
                </div>
              )}
              <div>
                <dt>Home</dt>
                <dd>{home ? buildingName(home.def) : 'Looking for somewhere'}</dd>
              </div>
              <div>
                <dt>Work</dt>
                <dd>
                  {job ? placeName(job) : r.stage === 'child' ? 'Too busy being small' : 'Between jobs'}
                </dd>
              </div>
            </dl>
            {r.traits.map((t) => {
              const def = content.traitById.get(t);
              return def?.blurb ? (
                <p key={t} class="small muted">
                  <b>{def.name}.</b> {def.blurb}
                </p>
              ) : null;
            })}
            {detail && (
              <ul class="mood-lines">
                {detail.moodLines.map((l) => (
                  <li key={l.label}>
                    <span>{NEED_LABEL[l.label] ?? l.label}</span>
                    <b class={l.value >= 0 ? 'plus' : 'minus'}>
                      {l.value >= 0 ? '+' : ''}
                      {Math.round(l.value)}
                    </b>
                  </li>
                ))}
              </ul>
            )}
          </More>
        </div>
      ) : (
        <div class="tab-body story">
          {detail?.bio && <p class="bio">{detail.bio}</p>}
          {detail && <Family session={session} detail={detail} />}
          <Heading>Friends</Heading>
          {detail && detail.friends.length > 0 ? (
            <ul class="people">
              {detail.friends.map((f) => (
                <li key={f.id}>
                  <button
                    type="button"
                    class="link"
                    onClick={() => (session.ui.selection.value = { kind: 'resident', id: f.id })}
                  >
                    {f.name}
                  </button>
                  <Hearts level={f.level} />
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No close friends yet. Benches help.</Empty>
          )}
          {detail && detail.householdMembers.length > 0 && (
            <>
              <Heading>Under the same roof</Heading>
              <p class="household-line">
                {detail.householdMembers.map((p, i) => (
                  <span key={p.id}>
                    {i > 0 && ', '}
                    <button
                      type="button"
                      class="link"
                      onClick={() => (session.ui.selection.value = { kind: 'resident', id: p.id })}
                    >
                      {p.name}
                    </button>
                  </span>
                ))}
              </p>
            </>
          )}
          <Heading>History</Heading>
          {detail && detail.history.length > 0 ? (
            <ol class="history">
              {[...detail.history].reverse().map((h, i) => (
                <li key={i}>
                  <span class="muted">{dayDate(h.day)}</span>
                  <span>{h.text === h.kind ? (HISTORY_WORD[h.kind] ?? h.kind) : h.text}</span>
                </li>
              ))}
            </ol>
          ) : (
            <Empty>Nothing written down yet.</Empty>
          )}
        </div>
      )}
    </Frame>
  );
}

/** A need shows when it weighs on mood, or when it is not simply full (a need a tier lacks stays at 100). */
function needShown(need: string, value: number): boolean {
  const i = NEED_IDS.indexOf(need as (typeof NEED_IDS)[number]);
  return (NEED_WEIGHTS[i] ?? 0) > 0 || value < 100;
}

/** Partner, parents, children, an apprenticeship, retirement. */
function Family({ session, detail }: { session: Session; detail: ResidentDetail }) {
  const go = (id: number) => (session.ui.selection.value = { kind: 'resident', id });
  const parents = detail.parents ?? [];
  const children = detail.children ?? [];
  const appr = detail.apprenticeship;
  if (!detail.partner && !parents.length && !children.length && !appr && !detail.retired) return null;
  const people = (list: { id: number; name: string }[]) =>
    list.map((p, i) => (
      <span key={p.id}>
        {i > 0 && (i === list.length - 1 ? ' and ' : ', ')}
        <button type="button" class="link" onClick={() => go(p.id)}>
          {p.name}
        </button>
      </span>
    ));
  return (
    <div class="family" data-testid="resident-family">
      <Heading>Family</Heading>
      <ul class="family-lines">
        {detail.partner && (
          <li>
            <Glyph id={detail.partner.married ? 'rings' : 'heart'} />
            <span>
              {detail.partner.married ? 'Married to ' : 'Walking out with '}
              {people([detail.partner])}
              {detail.partner.married ? '.' : '. Everyone has noticed.'}
            </span>
          </li>
        )}
        {parents.length > 0 && (
          <li>
            <Glyph id="home" />
            <span>
              {parents.length === 1 ? 'Parent: ' : 'Parents: '}
              {people(parents)}
            </span>
          </li>
        )}
        {children.length > 0 && (
          <li>
            <Glyph id="baby" />
            <span>
              {children.length === 1 ? 'A little one: ' : `${children.length} little ones: `}
              {people(children)}
            </span>
          </li>
        )}
        {appr && (
          <li>
            <Glyph id="apprentice" />
            <span>
              Apprenticed at the {buildingName(appr.trade).toLowerCase()} until {dayDate(appr.untilDay)}.
            </span>
          </li>
        )}
        {detail.retired && (
          <li>
            <Glyph id="seaside" />
            <span>Retired, with opinions about how things used to be done.</span>
          </li>
        )}
      </ul>
    </div>
  );
}

/** A story character's arc as a row of pips, its hint a tooltip away, the letters a click away. */
function StoryThread({ session, detail }: { session: Session; detail: ResidentDetail }) {
  const s = detail.story!;
  const me = session.mirror.seats.value.find((x) => x.seat === session.seat);
  const letters = lettersOf(session.mirror, s, me?.name || 'neighbor');
  const latest = letters[letters.length - 1];
  const finished = s.steps > 0 && s.step >= s.steps;
  const words = [
    `A story in letters: ${finished ? 'told' : stepWord(s.step, s.steps).toLowerCase()}.`,
    s.hint && !finished ? s.hint : '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <GlyphRow glyph="letter" tip={words} testid="resident-story">
      {s.steps > 0 && (
        <span class="story-pips" aria-hidden="true">
          {Array.from({ length: s.steps }, (_, i) => (
            <i key={i} class={i < s.step ? 'done' : i === s.step ? 'now' : ''} />
          ))}
        </span>
      )}
      {latest && (
        <GlyphButton
          glyph="letter"
          label="Read their last letter"
          testid="resident-letter"
          onClick={() => openLetter(session, latest)}
        />
      )}
    </GlyphRow>
  );
}
