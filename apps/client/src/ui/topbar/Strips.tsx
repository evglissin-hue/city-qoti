import type { GoodFamily } from '@qoti/content';
// The top bar's lens strips. The Ledger's reads the town's demand and balances; the Hearth's reads
// how folk are doing. Each reads only its own signals and draws what topbar/strip.ts works out.
import { content } from '@qoti/content';
import { DEMAND_KINDS, type MoodBand } from '@qoti/sim';
import type { Session } from '../../app/session';
import { FolkMark } from '../folkMark';
import { GoodIcon } from '../goodIcons';
import { MOOD_WORD } from '../hamlet';
import { gapSpot } from '../gaps';
import { Glyph } from '../icons';
import { toggleBook } from '../panels';
import { festivalChipText } from '../seasons';
import { FestivalChip, RenownChip } from '../SeasonChips';
import { zoneInk } from '../village';
import { FAMILY_ICON } from './families';
import { emptyHomesWait } from '../alerts';
import { readHands } from '../hands';
import { readSites } from '../sites';
import {
  chipReading,
  DEMAND_BAR,
  demandTitle,
  doorTitle,
  eveningReading,
  folkReading,
  gapsReading,
  materialReadings,
  patternsReading,
  winterReading,
  type ChipReading,
  type Trend,
} from './strip';

function DemandBars({ session }: { session: Session }) {
  const demand = session.mirror.demand.value;
  if (!demand) return null;
  return (
    <div class="demand-bars" role="group" aria-label="What the town wants zoned">
      <span class="demand-label" aria-hidden="true">
        Wanted
      </span>
      <span class="demand-row">
        {DEMAND_KINDS.map((kind, i) => {
          const bar = demand.bars[i];
          if (!bar) return null;
          const info = DEMAND_BAR[kind];
          return (
            <button
              key={kind}
              type="button"
              class={`demand-bar ${bar.lit ? 'lit' : 'quiet'}`}
              style={{ '--zone-ink': zoneInk(info.zone) }}
              data-testid={`demand-${kind}`}
              title={doorTitle(demandTitle(kind, bar), `the ${info.label} zone brush`)}
              aria-label={demandTitle(kind, bar).split('\n')[0]}
              onClick={() => session.tools?.select('zone', info.zone)}
            >
              <Glyph id={info.icon} class="demand-glyph" />
              <span class="demand-well">
                <i style={{ height: `${Math.max(6, Math.min(100, bar.value))}%` }} />
                {bar.lit && <b class="demand-dot" aria-hidden="true" />}
              </span>
              <span class="demand-word" aria-hidden="true">
                {info.label}
              </span>
            </button>
          );
        })}
      </span>
    </div>
  );
}

/** Residents in town and the jobs standing open; opens the Townsfolk panel. */
function FolkChip({
  session,
  testId = 'folk-chip',
  amountId = 'folk-amount',
  jobsId = 'folk-jobs',
}: {
  session: Session;
  testId?: string;
  amountId?: string;
  jobsId?: string;
}) {
  const m = session.mirror;
  void m.revision.value; // workplaces fill and empty as buildings change
  const hands = readHands(m);
  const households = m.town.value?.households ?? m.households.size;
  const r = folkReading(hands, households, emptyHomesWait(m));
  return (
    <button
      type="button"
      class={`folk-chip ${hands.folk === 0 ? 'empty' : ''}`}
      data-testid={testId}
      title={doorTitle(r.title, 'the Townsfolk book')}
      data-tip-title="Folk"
      onClick={() => toggleBook(session, 'people')}
    >
      <FolkMark />
      <span class="chip-stack">
        <span class="chip-top">
          <span class="chip-label">Folk</span>
        </span>
        {/* The {' '} after a chip's figure is for readers of the text (a screen reader, a test):
            the row is a flex line with its own gap, so the space itself draws nothing. */}
        <span class="chip-figures">
          <span class={`chip-amount ${hands.folk === 0 ? 'warm' : ''}`} data-testid={amountId}>
            {r.amount}
          </span>{' '}
          {r.jobs && (
            <span class={`chip-second ${r.warm ? 'warm' : ''}`} data-testid={jobsId}>
              {r.jobs.replace(/ jobs? open$/, '')}
              <span class="jobs-word"> {hands.openJobs === 1 ? 'job' : 'jobs'}</span> open
            </span>
          )}
        </span>
      </span>
    </button>
  );
}

/** A tiny up or down mark beside a figure; nothing when steady or unknown. */
function TrendMark({ t }: { t: Trend }) {
  if (t !== 'up' && t !== 'down') return null;
  return (
    <svg class={`trend-mark ${t}`} viewBox="0 0 8 8" aria-hidden="true">
      <path d={t === 'up' ? 'M4 1.2 L7 5.8 H1 Z' : 'M4 6.8 L7 2.2 H1 Z'} />
    </svg>
  );
}

function CoverBar({ r }: { r: Pick<ChipReading, 'fill' | 'reserveAt' | 'markAt'> }) {
  return (
    <span class="cover-bar" aria-hidden="true">
      <i style={{ width: `${Math.round(r.fill * 100)}%` }} />
      {r.reserveAt !== null && <u class="tick reserve" style={{ left: `${r.reserveAt * 100}%` }} />}
      {r.markAt !== null && <u class="tick mark" style={{ left: `${r.markAt * 100}%` }} />}
    </span>
  );
}

function BalanceChips({ session }: { session: Session }) {
  const m = session.mirror;
  const b = m.balances.value;
  if (!b) return null;
  const open = (family: GoodFamily) => {
    session.ui.balancesFamily.value = family;
    session.ui.panel.value = 'balances';
  };
  const winter = winterReading(b);
  void m.revision.value; // open sites come and go with the buildings
  const sites = readSites(m);
  const stocks = new Map((m.stocks.value?.lines ?? []).map((l) => [l.good, l.stock]));
  const chip = (line: (typeof b.lines)[number]) => {
    const r = chipReading(line);
    return (
      <button
        key={line.family}
        type="button"
        class={`balance-chip ${r.low ? 'low' : ''} ${r.easy ? 'easy' : ''}`}
        data-testid={`balance-${line.family}`}
        title={doorTitle(r.title, 'Balances')}
        onClick={() => open(line.family)}
      >
        <GoodIcon good={FAMILY_ICON[line.family]} />
        {/* Name and flavor pips, then the amount in store with the days it covers, then the bar. */}
        <span class="chip-stack">
          <span class="chip-top">
            <span class="chip-label">{r.label}</span>
            <span class="flavor-pips" aria-hidden="true">
              {r.pips.map((on, i) => (
                <i key={i} class={on ? 'on' : ''} />
              ))}
            </span>
          </span>
          <span class="chip-figures">
            <span class={`chip-amount ${r.empty ? 'warm' : ''}`}>{r.amount}</span>
            <TrendMark t={r.trend} />{' '}
            {r.cover && <span class={`chip-second cover-days ${r.coverWarm ? 'warm' : ''}`}>{r.cover}</span>}
          </span>
          <CoverBar r={r} />
        </span>
      </button>
    );
  };
  return (
    <div class="balance-chips" role="group" aria-label="What is in store">
      {b.lines.flatMap((line) => {
        if (line.family !== 'materials') return [chip(line)];
        return materialReadings({
          line,
          sites,
          stockOf: (good) => stocks.get(good),
          rank: m.town.value?.rank,
        }).map((r) => (
          <button
            key={r.good}
            type="button"
            class={`balance-chip material ${r.warm ? 'low' : ''} ${r.easy ? 'easy' : ''}`}
            data-testid={`material-${r.good}`}
            title={doorTitle(r.title, 'Balances')}
            onClick={() => open('materials')}
          >
            <GoodIcon good={r.good} />
            <span class="chip-stack">
              <span class="chip-top">
                <span class="chip-label">{r.label}</span>
              </span>
              <span class="chip-figures">
                <span class={`chip-amount ${r.warm ? 'warm' : ''}`}>{r.of ?? r.amount}</span>
              </span>
              <CoverBar r={{ fill: r.fill, reserveAt: null, markAt: null }} />
            </span>
          </button>
        ));
      })}
      {winter && (
        <button
          type="button"
          class="winter-reserve"
          data-testid="winter-reserve"
          title={doorTitle(winter.title, 'Balances')}
          onClick={() => (session.ui.panel.value = 'balances')}
        >
          <Glyph id="snowflake" />
          <span class="cover-bar" aria-hidden="true">
            <i style={{ width: `${Math.round(winter.fill * 100)}%` }} />
          </span>
        </button>
      )}
    </div>
  );
}

/** The Ledger's strip: folk, what is in store, and what the town wants grown. */
export function LedgerStrip({ session }: { session: Session }) {
  return (
    <div class="lens-strip ledger-strip" data-testid="ledger-strip">
      <FolkChip session={session} />
      <BalanceChips session={session} />
      <DemandBars session={session} />
    </div>
  );
}

/** The Hearth's strip: how folk feel, wishes waiting, the festival and renown. */
export function HearthStrip({ session }: { session: Session }) {
  const m = session.mirror;
  void m.hamletRevision.value;
  let mood = 0;
  let folk = 0;
  for (const r of m.residents.values()) {
    mood += r.moodBand;
    folk++;
  }
  const band = folk ? Math.round(mood / folk) : 2;
  const wishes = m.wishes.size;
  const evening = eveningReading(m.town.value?.evenings);
  const gaps = m.gaps.value?.open;
  const gapsRead = gapsReading(gaps);
  const festival = festivalChipText(m.festival.value, m.tick.value);
  const renown = m.renown.value;
  const pages = [...m.patterns.values()];
  const patterns = patternsReading(
    pages.filter((p) => p.discovered).length,
    content.patterns.length,
    pages.filter((p) => p.hinted && !p.discovered).length,
  );
  // Each chip is a label over its figure, as the Ledger's are, so the two rows read alike and
  // the bar keeps one height whichever lens is up.
  return (
    <div class="lens-strip hearth-strip" data-testid="hearth-strip">
      <FolkChip
        session={session}
        testId="hearth-folk"
        amountId="hearth-folk-amount"
        jobsId="hearth-folk-jobs"
      />
      <button
        type="button"
        class="strip-chip"
        data-testid="hearth-mood"
        title={
          folk
            ? `Mood: on the whole, the valley feels ${MOOD_WORD[band as MoodBand].toLowerCase()}.\nOpens the Townsfolk book.`
            : 'Mood: nobody has moved in yet, families walk in from the valley gate.\nOpens the Townsfolk book.'
        }
        onClick={() => toggleBook(session, 'people')}
      >
        <span class={`mood-dot band-${band}`} aria-hidden="true" />
        <span class="chip-stack">
          <span class="chip-label">Mood</span>
          <span class="chip-figures">
            <span class="chip-amount">{folk ? MOOD_WORD[band as MoodBand] : 'Nobody yet'}</span>
          </span>
        </span>
      </button>
      <button
        type="button"
        class={`strip-chip ${wishes > 0 ? '' : 'easy'}`}
        data-testid="hearth-wishes"
        title={'Wishes: what folk have voiced and are waiting on.\nOpens the Wishes book.'}
        onClick={() => toggleBook(session, 'wishes')}
      >
        <Glyph id="wishes" />
        <span class="chip-stack">
          <span class="chip-label">Wishes</span>
          <span class="chip-figures">
            {wishes > 0 ? (
              <>
                <span class="chip-amount">{wishes}</span> <span class="chip-second strip-word">waiting</span>
              </>
            ) : (
              <span class="chip-second strip-word">none waiting</span>
            )}
          </span>
        </span>
      </button>
      <button
        type="button"
        class={`strip-chip patterns-chip ${pages.length === 0 ? 'easy' : ''}`}
        data-testid="hearth-patterns"
        title={doorTitle(patterns.title, 'the Pattern Book')}
        onClick={() => toggleBook(session, 'patterns')}
      >
        <Glyph id="patterns" />
        <span class="chip-stack">
          <span class="chip-label">Patterns</span>
          <span class="chip-figures">
            <span class="chip-amount" data-testid="hearth-patterns-amount">
              {patterns.amount}
            </span>{' '}
            <span class={`chip-second strip-word ${patterns.warm ? 'warm' : ''}`}>{patterns.second}</span>
          </span>
        </span>
      </button>
      {evening && (
        <button
          type="button"
          class="strip-chip evening-chip"
          data-testid="hearth-evenings"
          title={evening.title}
          onClick={() => toggleBook(session, 'chronicle')}
        >
          <Glyph id="lantern" />
          <span class="chip-stack">
            <span class="chip-label">Evenings</span>
            <span class="chip-figures">
              <span class="chip-amount">{evening.out.replace(/ out$/, '')}</span>{' '}
              <span class="chip-second strip-word">out, {evening.word}</span>
            </span>
            <CoverBar r={{ fill: evening.fill, reserveAt: null, markAt: null }} />
          </span>
        </button>
      )}
      {gapsRead && gaps && (
        <button
          type="button"
          class="strip-chip gaps-chip"
          data-testid="hearth-gaps"
          title={gapsRead.title}
          onClick={() => {
            const { x, z } = gapSpot(gaps[0]!);
            session.render?.focus(x, z);
          }}
        >
          <Glyph id="note" />
          <span class="chip-stack">
            <span class="chip-label">Gaps</span>
            <span class="chip-figures">
              <span class="chip-amount">{gapsRead.label.replace(/ (gaps?) open$/, '')}</span>{' '}
              <span class="chip-second strip-word">{gapsRead.label.replace(/^\d+ /, '')}</span>
            </span>
          </span>
        </button>
      )}
      <span class="strip-end">
        {festival && (
          <span class="strip-labeled">
            <span class="chip-label">Festival</span>
            <FestivalChip session={session} />
          </span>
        )}
        {renown && (
          <span class="strip-labeled">
            <span class="chip-label">Renown</span>
            <RenownChip session={session} />
          </span>
        )}
      </span>
    </div>
  );
}
