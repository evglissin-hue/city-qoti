import { BuildingSeasonLines } from './seasonParts';
import { content } from '@qoti/content';
import {
  calendar,
  LEVEL_UP_DAYS,
  PENNIES_PER_COIN,
  storageOf,
  WORK_HOURS,
  type BuildingDetail,
  type BuildingView,
  type ResidentDetail,
} from '@qoti/sim';
import { useState } from 'preact/hooks';
import type { Session } from '../../app/session';
import { removeWithCare } from '../../input/removal';
import { buildingName, capital, coins, placeName, seatLabel } from '../format';
import { rejectText } from '../messages';
import { CONSTRUCTION_STAGES, statusWords, TIER_WORD } from '../hamlet';
import { topTrouble } from '../signWords';
import { doingLine, homesBeside, kindWord } from './buildingWords';
import { priceText, zoneInk } from '../village';
import { homeProgressLine, nextLevelLine } from './levelWords';
import { calledByLine } from '../callWords';
import { keeperFamily, keeperLine, PinButton, businessName, statusIsTrouble, handsText } from './Businesses';
import { Glyph } from '../icons';
import { lookInput } from '../../render/lookInput';
import { Portrait } from '../Portrait';
import { BuildingMasterLines } from './masterLines';
import { PostOfficeLetters } from './postOfficeLetters';
import { TownBuildingLines, TownEraLines } from './TownBuildingLines';
import { styleWords } from './townBuildingWords';
import { ClueSlips } from '../riddle/ClueSlip';
import { Thread } from './Thread';
import { climbLine, todayLine } from './specializedWords';
import { chipTone, chipWords, kindGlyph } from './cardWords';
import {
  Count,
  Frame,
  GlyphButton,
  GlyphRow,
  GoodTally,
  Hands,
  MiniBar,
  More,
  Pips,
  StatusChip,
  Tip,
  useInspect,
  type HandsWorker,
} from './parts';

/** What a building's status chip says: the full sentence, its toned short form and whether it is trouble. */
export function buildingStatus(
  session: Session,
  b: BuildingView,
  detailStatus?: string[],
): { sentence: string; text: string; tone: ReturnType<typeof chipTone> } | null {
  const m = session.mirror;
  const rt = b.rt;
  if (!rt) return null;
  const site = b.stage === 'construction' && rt.construction;
  const biz = m.businesses.get(b.id);
  // A trouble that draws a sign over the roof comes first, before any business's own line, so
  // the chip never says "At work" under a "No road" sign.
  const sign = topTrouble(b);
  const words = statusWords(rt.status ?? 0);
  if (sign) words.sort((a, c) => (c === sign.words ? 1 : 0) - (a === sign.words ? 1 : 0));
  const status =
    sign && biz && !site
      ? [sign.words]
      : biz && !site
        ? statusIsTrouble(biz.status)
          ? [biz.status]
          : []
        : detailStatus?.length
          ? detailStatus
          : words;
  const sentence =
    biz && !site && !sign
      ? restReason(biz.status, rt, calendar(m.tick.value).hour)
      : status.length
        ? status.join('. ') + '.'
        : site
          ? 'Coming along nicely.'
          : quietLine(b);
  return { sentence, text: chipWords(sentence), tone: chipTone(sentence, status.length > 0) };
}

/**
 * A building's runtime, as a schematic card: the kind glyph, name and level pips; one status
 * chip; rows of glyph, shape and number (hands, work, store, condition, level, home); the thread as
 * a strip; glyph buttons for the actions. The words wait in tooltips and in the folded "More".
 */
export function BuildingInspector({ session, id }: { session: Session; id: number }) {
  const m = session.mirror;
  void m.revision.value;
  void m.hamletRevision.value;
  void m.villageRevision.value;
  void m.placesRevision.value;
  const b = m.buildings.get(id);
  const detail = useInspect<BuildingDetail>((k, i) => session.inspect(k, i), 'building', id, b);
  if (!b) return null;
  const def = content.buildingById.get(b.def);
  const rt = b.rt;
  const seats = m.seats.value;
  const by = seatLabel(seats, b.builtBy, session.seat);
  const close = () => (session.ui.selection.value = null);
  const site = b.stage === 'construction' && rt?.construction;
  const biz = m.businesses.get(id);
  const read = buildingStatus(session, b, detail?.status);
  const household = detail?.household ?? findHousehold(session, b);
  // A business (a farmstead, workshop or shop with a trade) says so, whatever its building.
  const kicker = site ? 'Construction site' : kindWord(def, b.trade);
  // What it does where it stands, in words that are true of this building (buildingWords.ts).
  const doing = site
    ? null
    : doingLine(def, {
        detail: detail ?? undefined,
        family: household?.family,
        winter: m.clock.value.season === 3,
        beside:
          def?.tags?.includes('garden-bed') && b.stage === 'built'
            ? homesBeside(b, m.buildings.values(), m.households.values())
            : undefined,
        tradeBlurb: b.trade ? content.tradeById.get(b.trade)?.blurb : undefined,
        level: b.level,
      });
  // A standard valley keeps its town hall, so it offers no Remove.
  const hostedPlace = m.placeOf(id);
  const keepsHall = b.def === 'town-hall' && m.settings.value.mode === 'standard';
  const openResident = (rid: number) => (session.ui.selection.value = { kind: 'resident', id: rid });
  const sign = signTitle(b);

  // The level: a business's (of 3) or a specialized building's climb (of its own top).
  const climb = detail?.climb && def && !site ? detail.climb : undefined;
  const level = biz?.trade ? biz.level : climb?.level;
  const levelMax = climb?.max ?? 3;
  const unlocked = session.mirror.town.value?.unlocked;
  const bizNext = biz?.trade ? nextLevelLine(biz, content.tradeById.get(biz.trade), unlocked) : null;
  // A business by the place that called its trade says so while the place stands.
  const calledLine = biz?.trade && !site ? calledByLine(session.mirror, b.id) : null;
  const climbWords =
    climb && def ? [climbLine(climb, def), !climb.resting ? todayLine(climb, def) : null] : [];
  const levelTip = climb && def ? `Level ${climb.level}. ${climbWords.filter(Boolean).join(' ')}` : bizNext;
  const climbing = climb
    ? climb.days > 0 && climb.level < climb.max
    : !!biz?.trade && biz.levelDays > 0 && biz.level < 3;
  const levelBar = climb ? climb.days / Math.max(1, climb.upDays) : biz ? biz.levelDays / LEVEL_UP_DAYS : 0;

  const workers: HandsWorker[] = detail?.workers ?? [];
  const open = rt ? rt.jobs - rt.workers : 0;
  const handsTip = rt
    ? [
        `${rt.present} in, ${rt.workers} of ${rt.jobs} jobs filled.`,
        open > 0 ? `${open} ${open === 1 ? 'job' : 'jobs'} open.` : '',
        workers.length
          ? `${workers.map((w) => `${w.name} (${w.present ? 'here' : 'out'})`).join(', ')}.`
          : '',
        rt.workers === 0 ? 'Nobody yet. Someone will turn up when a household needs work.' : '',
      ]
        .filter(Boolean)
        .join(' ')
    : '';
  const stored = rt ? sum(rt.store) : 0;
  const room = storageOf(b);

  const mark = kindGlyph(def, b.trade);
  return (
    <Frame
      id="building-inspector"
      class={`inspector-panel building ${site ? 'is-site' : mark === 'home' ? 'is-home' : ''}`}
      glyph={mark}
      kicker={sign ? `${kicker}. ${placeName(b)}` : kicker}
      title={sign ?? placeName(b)}
      pips={
        level !== undefined && level !== null ? (
          <Pips on={level} max={levelMax} tip={levelTip ?? `Level ${level} of ${levelMax}`} />
        ) : undefined
      }
      onClose={close}
    >
      {read && (
        <div class="chip-row">
          <StatusChip tone={read.tone} text={read.text} tip={read.sentence} testid="building-status" />
          {hostedPlace && (
            <span data-testid="building-place" class="place-link">
              <Tip text={`Of an evening: ${hostedPlace.name}`}>
                <button
                  type="button"
                  class="place-chip"
                  onClick={() => (session.ui.selection.value = { kind: 'place', id: hostedPlace.id })}
                >
                  <Glyph id="lantern" />
                  <span>{hostedPlace.name}</span>
                </button>
              </Tip>
            </span>
          )}
        </div>
      )}

      <ClueSlips session={session} at={[`building:${id}`]} />

      {calledLine && (
        <p class="small muted" data-testid="business-called">
          <Glyph id="patterns" /> {calledLine}
        </p>
      )}

      {site && rt?.construction && (
        <div class="site">
          <ol class="stages" aria-label="Construction stages">
            {CONSTRUCTION_STAGES.map((name, i) => (
              <li
                key={name}
                class={i < rt.construction!.stage ? 'done' : i === rt.construction!.stage ? 'now' : ''}
              >
                <Tip text={name} focusable>
                  <i />
                </Tip>
              </li>
            ))}
          </ol>
          <GlyphRow
            glyph="building"
            label="Built so far"
            tip={`${CONSTRUCTION_STAGES[rt.construction.stage] ?? 'Going up'}: ${Math.round(rt.construction.progress * 100)}% done`}
            testid="construction-progress"
          >
            <MiniBar value={rt.construction.progress} tone="ochre" />
            <Count n={Math.round(rt.construction.progress * 100)} />%
          </GlyphRow>
          <GlyphRow glyph="stores" label="Materials" tip="Delivered so far, of what the site needs">
            <Materials needs={rt.construction.needs} delivered={rt.construction.delivered} />
          </GlyphRow>
        </div>
      )}

      {!site && rt && (
        <>
          {rt.jobs > 0 && (
            <Hands
              jobs={rt.jobs}
              filled={rt.workers}
              present={rt.present}
              workers={workers}
              onOpen={openResident}
              tip={handsTip}
            />
          )}
          {detail?.method && (
            <GlyphRow
              glyph="clock"
              label="This batch"
              tip={`${detail.method.name}: a batch every ${detail.method.hours} ${detail.method.hours === 1 ? 'hour' : 'hours'} of work`}
            >
              <MiniBar value={rt.progress} tone="sage" testid="production-progress" />
              <span class="row-note" data-testid="batch-left">
                {batchLeft(rt.progress, detail.method.hours, read?.tone === 'ok')}
              </span>
            </GlyphRow>
          )}
          {(rt.input.length > 0 || rt.output.length > 0) && (
            <GlyphRow
              glyph="cart"
              label="On hand"
              tip="Supplies in, and what is made and waiting to go"
              testid="flow-row"
            >
              <span class="flow-goods">
                {rt.input.length > 0 && <GoodTally items={rt.input} named />}
                {rt.input.length > 0 && rt.output.length > 0 && <Glyph id="arrow" class="flow-arrow" />}
                {rt.output.length > 0 && <GoodTally items={rt.output} named />}
              </span>
            </GlyphRow>
          )}
          {!!def?.storage && (
            <GlyphRow
              glyph="stores"
              label="In store"
              tip={`Stores ${stored} of ${room}.${stored === 0 ? ' Empty shelves.' : ''}`}
              testid="store-row"
            >
              <MiniBar value={stored / Math.max(1, room)} tone="river" />
              <Count n={stored} of={room} />
            </GlyphRow>
          )}
          {!!def?.storage && stored > 0 && (
            <div class="flow-row store-goods">
              <GoodTally items={[...rt.store].sort((a, b) => b[1] - a[1])} named />
            </div>
          )}
          {detail?.served && (
            <GlyphRow
              glyph="coverage"
              label="Serves"
              tip={`Serves ${detail.served.residents} of ${detail.served.capacity} residents nearby.`}
            >
              <MiniBar value={detail.served.residents / Math.max(1, detail.served.capacity)} tone="sage" />
              <Count n={detail.served.residents} of={detail.served.capacity} unit="folk" />
            </GlyphRow>
          )}
          {rt.condition < 100 && (
            <GlyphRow glyph="wrench" label="Condition" tip={`Condition ${Math.round(rt.condition)}%`}>
              <MiniBar value={rt.condition / 100} tone={rt.condition < 70 ? 'warn' : 'sage'} />
              <Count n={Math.round(rt.condition)} />%
            </GlyphRow>
          )}
          {climbing && (
            <GlyphRow glyph="up" label={`To level ${(level ?? 0) + 1}`} tip={levelTip} testid="level-row">
              <MiniBar value={levelBar} tone="ochre" />
              <Count
                n={climb ? climb.days : biz!.levelDays}
                of={climb ? climb.upDays : LEVEL_UP_DAYS}
                unit="days"
              />
            </GlyphRow>
          )}
        </>
      )}

      {!site && def?.tags?.includes('post-office') && <PostOfficeLetters session={session} />}

      {detail && <VillageDetail session={session} detail={detail} household={household} />}

      {!site && <TownBuildingLines session={session} b={b} detail={detail} />}

      {!site && <Thread session={session} subject={{ kind: 'building', id: b.id }} routeWhen="request" />}

      <div class="panel-actions glyph-actions">
        {!site && rt && rt.jobs > 0 && (
          <GlyphButton
            glyph="pause"
            label={rt.paused ? 'Paused (workers stay home)' : 'Pause work here'}
            testid="pause"
            word={rt.paused ? 'Paused' : 'Pause'}
            pressed={rt.paused}
            onClick={() => session.submit({ t: 'build.setPaused', id: b.id, paused: !rt.paused })}
          />
        )}
        {site && rt?.construction && (
          <GlyphButton
            glyph="fast"
            label="Rush this one (porters and builders come here first)"
            testid="priority"
            word="Rush"
            pressed={rt.construction.priority}
            onClick={() =>
              session.submit({ t: 'build.setPriority', id: b.id, priority: !rt.construction!.priority })
            }
          />
        )}
        {biz && <PinButton session={session} b={biz} />}
        <GlyphButton
          glyph="customize"
          label="Customize"
          word="Style"
          testid="customize-open"
          onClick={() => {
            session.ui.customize.value = b.id;
          }}
        />
        {keepsHall && (
          <GlyphButton
            glyph="project"
            label="Village projects"
            word="Projects"
            testid="open-projects"
            onClick={() => {
              session.ui.panel.value = 'projects';
            }}
          />
        )}
        {!keepsHall && (
          <GlyphButton
            glyph="trash"
            label="Remove"
            testid="remove"
            danger
            onClick={() => {
              const thing = (def?.name ?? b.def).toLowerCase();
              const piece = {
                builtBy: b.builtBy,
                handmade: b.handmade,
                thing,
                x: b.x,
                z: b.z,
                building: true,
              };
              void removeWithCare(session, piece, { t: 'build.remove', ids: [b.id] });
            }}
          />
        )}
      </div>

      <More>
        {doing && (
          <p class="small" data-testid="building-does">
            {doing}
          </p>
        )}
        {detail && <BuildingSeasonLines session={session} detail={detail} />}
        <BusinessLines session={session} id={b.id} />
        {detail && !site && <BuildingMasterLines session={session} detail={detail} />}
        {detail && <LotLines detail={detail} />}
        {!site && <TownEraLines session={session} b={b} detail={detail} />}
        <p class="credit">
          <Glyph id="home" />
          <span>
            {capital(`built by ${by}`)}
            {b.handmade && <span class="handmade"> with a personal touch</span>}
            {b.foundation && ', set into the hillside'}.
          </span>
        </p>
        {site && def?.cost?.coins ? (
          <p class="muted small">Removing a site refunds its {coins(def.cost.coins * 100)} in full.</p>
        ) : null}
        {keepsHall && (
          <p class="muted small" data-testid="hall-stays">
            {rejectText('HALL_STAYS')}
          </p>
        )}
      </More>
    </Frame>
  );
}

/** A business's trade, keeper, hands, its climb in words, and the pin's note (the shape is in the rows). */
function BusinessLines({ session, id }: { session: Session; id: number }) {
  void session.mirror.villageRevision.value;
  const biz = session.mirror.businesses.get(id);
  if (!biz?.trade) return null;
  const family = keeperFamily(session, biz);
  const next = nextLevelLine(biz, content.tradeById.get(biz.trade), session.mirror.town.value?.unlocked);
  return (
    <div class="business-inspect" data-testid="business-lines">
      <p class="business-name">
        <strong>{businessName(biz)}</strong>
      </p>
      <p class="small muted">
        {keeperLine(family)}. {handsText(biz)}.
      </p>
      {next && (
        <p class="small muted" data-testid="business-next">
          {next}
        </p>
      )}
      {biz.pinned && <p class="small muted">Pinned: it keeps its trade.</p>}
    </div>
  );
}

/** What is left of a batch, in game time: "about 20 min to go", "about 3 hours to go", or on hold. */
export function batchLeft(progress: number, hours: number, working: boolean): string {
  if (!working) return progress > 0 ? 'on hold' : 'not started';
  const left = Math.max(0, 1 - progress) * hours;
  if (left < 1) {
    const min = Math.max(10, Math.round((left * 60) / 10) * 10);
    return min >= 60 ? 'about an hour to go' : `about ${min} min to go`;
  }
  const h = Math.round(left);
  return h === 1 ? 'about an hour to go' : `about ${h} hours to go`;
}

/**
 * A signed sum as the cards say money: whole coins ("+69", "\u221218"), one decimal only under
 * ten ("+4.5"). The exact figure is the tooltip's.
 */
export function wholeCoins(pennies: number): string {
  const v = Math.abs(pennies) / PENNIES_PER_COIN;
  const text = v < 10 ? String(Math.round(v * 10) / 10) : String(Math.round(v));
  return `${pennies < 0 && text !== '0' ? '\u2212' : '+'}${text}`;
}

/** The exact figure, for the tooltip: "+69.31 coins". */
function exactCoins(pennies: number): string {
  return `${pennies < 0 ? '\u2212' : '+'}${priceText(Math.abs(pennies))} coins`;
}

function WholeCoins({ pennies }: { pennies: number }) {
  return (
    <span class={`price ${pennies >= 0 ? 'plus' : 'minus'}`} title={exactCoins(pennies)}>
      <Glyph id="coin" />
      {wholeCoins(pennies)}
    </span>
  );
}

function sum(pairs: [string, number][]): number {
  return pairs.reduce((n, [, q]) => n + q, 0);
}

export function signTitle(b: BuildingView): string | null {
  const sign = b.custom?.sign;
  return typeof sign === 'string' && sign.trim() ? sign.trim() : null;
}

/**
 * A bare "Resting" says why when the card can tell: the hands are home for the night, or out
 * about the town by day. Anything else is left as the sim said it.
 */
export function restReason(
  status: string,
  rt: { jobs: number; workers: number; present: number },
  hour: number,
): string {
  if (status.trim().replace(/\.$/, '') !== 'Resting') return status;
  if (rt.jobs <= 0 || rt.workers <= 0 || rt.present > 0) return status;
  const [open, shut] = WORK_HOURS;
  return hour >= open && hour < shut ? 'Hands out on errands' : 'Shut for the night';
}

/** Nothing is wrong. What the building does is its own line (`doingLine`), so this only says how it is. */
function quietLine(b: BuildingView): string {
  if (b.rt?.paused) return 'Paused.';
  if (b.rt?.jobs) return 'Humming along.';
  return 'All in order.';
}

/** Needs still to come and delivered so far, as chips per good: delivered of total. */
function Materials({ needs, delivered }: { needs: [string, number][]; delivered: [string, number][] }) {
  const goods = new Map<string, { got: number; left: number }>();
  for (const [g, q] of delivered) goods.set(g, { got: q, left: 0 });
  for (const [g, q] of needs) goods.set(g, { got: goods.get(g)?.got ?? 0, left: q });
  if (!goods.size) return <span class="muted small">Nothing more to bring.</span>;
  const room = new Map<string, number>();
  const items: [string, number][] = [];
  for (const [g, { got, left }] of goods) {
    items.push([g, got]);
    room.set(g, got + left);
  }
  return <GoodTally items={items} of={room} named />;
}

function findHousehold(session: Session, b: BuildingView) {
  for (const h of session.mirror.households.values()) {
    if (h.homeId !== b.id) continue;
    return {
      id: h.id,
      family: h.family,
      members: h.members.map((id) => {
        const r = session.mirror.residents.get(id);
        return { id, name: r ? `${r.given} ${r.family}` : 'Someone' };
      }),
    };
  }
  return undefined;
}

/** The lot a building grew on and its style, in the fold. */
function LotLines({ detail }: { detail: BuildingDetail }) {
  const lot = detail.lot;
  if (!lot) return null;
  const zone = content.zoneById.get(lot.zone);
  const style = detail.b.style || lot.style;
  return (
    <p class="lot-line small" data-testid="building-lot">
      <i class="zone-dot" style={{ '--zone': zoneInk(lot.zone) }} />
      <span>
        Grew on a {(zone?.name ?? 'zoned').toLowerCase()} lot
        {style ? `, ${styleWords(style)}` : ''}.
        {lot.desirability > 0 && (
          <span class="muted">
            {' '}
            A {lot.desirability >= 60 ? 'sought-after' : lot.desirability >= 35 ? 'decent' : 'modest'} spot.
          </span>
        )}
      </span>
    </p>
  );
}

/**
 * What the village adds to a building as shapes: a home's tier bar and the family's
 * portraits, the upgrade it waits on, and (in the Ledger lens) its profit as one signed number.
 */
function VillageDetail({
  session,
  detail,
  household,
}: {
  session: Session;
  detail: BuildingDetail;
  household: { id: number; family: string; members: { id: number; name: string }[] } | undefined;
}) {
  const [openProfit, setOpenProfit] = useState(false);
  const ledger = session.ui.lens.value === 'ledger';
  // A home reads like its first resident does: the days toward the next tier and what is missing.
  // A Settler home's runtime keeps no tier until its household first moves up, so its tier and
  // road are read from the household in the Mirror (the player's chair: no Settler home said either).
  const home = !!content.buildingById.get(detail.b.def)?.housing;
  const hh = detail.household ? session.mirror.households.get(detail.household.id) : undefined;
  const tier = detail.tier ?? (home ? hh?.tier : undefined);
  const first = tier ? detail.household?.members[0]?.id : undefined;
  const homeDetail = useInspect<ResidentDetail>(
    (k, i) => session.inspect(k, i),
    'resident',
    first ?? null,
    session.mirror.hamletRevision.value,
  );
  const homeLine = homeDetail ? homeProgressLine(homeDetail.tierProgress) : null;
  const prog = homeDetail?.tierProgress;
  const tierWord = tier ? (TIER_WORD[tier]?.toLowerCase() ?? tier) : '';
  return (
    <>
      {(tier || household) && (
        <GlyphRow
          glyph="home"
          label={tier ? `${capital(tierWord)} home` : 'Home'}
          testid="building-tier"
          tip={[
            tier ? `A ${tierWord} home.` : '',
            homeLine ?? '',
            household ? `Home of the ${household.family} family` : '',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          {prog && prog.needed > 0 && (
            <span data-testid="home-progress">
              <MiniBar value={prog.days / prog.needed} tone="sage" />
            </span>
          )}
          {household && (
            <span class="portraits">
              {household.members.map((p) => {
                const r = session.mirror.residents.get(p.id);
                return (
                  <Tip key={p.id} text={p.name}>
                    <button
                      type="button"
                      class="portrait-badge"
                      aria-label={p.name}
                      onClick={() => (session.ui.selection.value = { kind: 'resident', id: p.id })}
                    >
                      {r ? (
                        <Portrait who={lookInput(session.mirror, r)} size={26} mood={r.moodBand} />
                      ) : (
                        <Glyph id="person" />
                      )}
                    </button>
                  </Tip>
                );
              })}
            </span>
          )}
        </GlyphRow>
      )}
      {detail.upgrade && (
        <GlyphRow
          glyph="up"
          label={`Becoming a ${buildingName(detail.upgrade.to).toLowerCase()}`}
          testid="building-upgrade"
          tip={`Becoming a ${buildingName(detail.upgrade.to).toLowerCase()}. ${
            detail.upgrade.waiting.length ? '' : 'Everything has arrived; the builders are on it.'
          }`}
        >
          <GoodTally items={detail.upgrade.waiting} named />
        </GlyphRow>
      )}
      {ledger && detail.profit && (
        <div
          class={`profit-card ${detail.profit.perDay >= 0 ? 'gain' : 'loss'}`}
          data-testid="building-profit"
        >
          <Tip
            text={`${detail.profit.perDay >= 0 ? 'Earns its keep' : 'Runs at a loss'}: ${exactCoins(detail.profit.perDay)} a work day`}
          >
            <button
              type="button"
              class="profit-row"
              aria-expanded={openProfit}
              onClick={() => setOpenProfit(!openProfit)}
            >
              <Glyph id={detail.profit.perDay >= 0 ? 'up' : 'down'} />
              <span class="profit-word">{detail.profit.perDay >= 0 ? 'Earns' : 'Loses'}</span>
              <b class={detail.profit.perDay >= 0 ? 'plus' : 'minus'}>
                <WholeCoins pennies={detail.profit.perDay} />
              </b>
              <span class="profit-word">a work day</span>
            </button>
          </Tip>
          {openProfit && (
            <div class="profit-lines">
              {detail.profit.lines.map((l) => (
                <p key={l.label}>
                  <span>{l.label}</span>
                  <span class={l.pennies >= 0 ? 'plus' : 'minus'}>
                    <WholeCoins pennies={l.pennies} />
                  </span>
                </p>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
}
