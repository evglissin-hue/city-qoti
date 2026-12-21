// The playability audit (the dead-end hunt, docs/spec/31-parallel-development.md): the autoplayer
// plays several seeds through a full year (24 days), each again as a newcomer pair (newcomer.ts),
// and one seed on through the Village chapter,
// and everything that would stop a player is collected: the health watch's issues (site-stalled,
// site-cut-off, builders-idle, resident-stuck, no-builders, festival-no-show and, for the zones-first
// Ledger: business-short, a business or specialized building a whole day short of an input the
// carrier may buy; site-unsupplied, a construction site waiting on a good no maker and no carrier
// will bring; demand-unanswered, a demand bar lit three days with no empty lot of its zone;
// growth-wait-broken, a bar that says a lot waits and building starts at the next pass, three
// days running, with nothing started; R2C, gap-unmeetable (a gap of a kind the town cannot meet at
// all, a day); R2X, building-cut-off (a built building nobody can walk to, a day: the class behind
// site-cut-off once the site is done), growth-waits-unseen (homes held back by quiet evenings a day
// with neither the Homes bar's reason nor a gap saying so); R2E, for the evening round: gap-dead-end (an open gap no command
// could close, a day), place-unreachable (a place no home door can walk to, a day), treats-unsold (an
// outlet with Treats on its shelf and a place in reach whose visitors bought none for a season of
// evenings), tier-unreachable (an evenings gate no town can build) and garden-grown (a garden lot
// something grew on); P3A, hands-spiral (food short and food jobs open two middays running while
// hands work past the first elsewhere, or sites pile up with the Homes bar silent); all quiet on the stand-ins; `EXPLAINED` holds the one newcomer-profile limit (treats-unsold);
// site-rule-broken, a specialized building whose woods, open ground or road went; wish-dead-end,
// guide-dead-end and story-dead-end, a goal nothing can meet) and, per wish template, how many were
// offered, granted and let go (and how many let go while impossible). Standing orders are
// gone, so no order is ever left unfilled (`packages/sim/src/view/health.ts`).
//
// `npm run audit -w @qoti/bench [seed ...]` (default willow hazel oak birch); AUDIT_JSON=<file>
// writes the results; AUDIT_DAYS and AUDIT_VILLAGE_DAYS override the lengths (the unit test uses
// them). Exits non-zero when a dead-end flag appears. 'wish-never-granted' (a template offered three
// times or more and never granted) is a warning: it prints but does not fail.
import { content } from '@qoti/content';
import {
  achievable,
  BUILD_HOURS,
  calendar,
  evaluate,
  rankAtLeast,
  setPlaceVerify,
  START_HOUR,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  type HealthIssue,
  type WorldState,
} from '@qoti/sim';
import { writeFileSync } from 'node:fs';
import { autoplay, type AutoplayOptions } from './autoplay';
import { heldActions, stuckCommands, STUCK_DAYS, type StuckCommand } from './decisions';
import { fixtureTown } from './townFixture';

export const DEFAULT_SEEDS = ['willow', 'hazel', 'oak', 'birch'];
export const YEAR_DAYS = 24;
export const VILLAGE_DAYS = 44;
export const VILLAGE_SEED = 'hazel';
/** Days the Town fixture is played on for, where the Town's dead ends live. */
export const TOWN_DAYS = 12;
/** A template offered this many times and never granted is flagged. */
export const NEVER_GRANTED_AFTER = 3;

/**
 * Flags a known stand-in still raises, each with the cycle whose system removes it, so the audit
 * prints them as explained instead of failing the run. R1X emptied it as the wave landed: a flag
 * that outlives its stand-in is a dead end again.
 */
export const EXPLAINED: readonly {
  kind: HealthIssue['kind'];
  match: RegExp;
  /** The runs (`seed/label`) the entry covers; with none, every run. */
  run?: RegExp;
  why: string;
}[] = [
  {
    kind: 'treats-unsold',
    match:
      /^market-stall #\d+ has had Treats on the shelf and visitors at \d+ places? in reach for \d+ evenings and sold none$/,
    run: /\/newcomer$/,
    why:
      'a limit of the newcomer pair, not a stuck shelf (P3A; hazel/newcomer, traced through tradePass): ' +
      'the few households out each evening either owed under one Treat (a line accrues 30 to 40 hundredths a day, ' +
      'so a household buys about every third evening), had bought tonight at an earlier stop, or, from Village rank ' +
      'when Treats are paid, held 200 to 292 pennies against a cheapest Treat of 300 (187 of 187 refusals at the stall ' +
      'were the purse); with no places or decor for five evenings (NEWCOMER_LATE) the town is thin. The tuned runs, ' +
      'with places from the first evening, flag nothing in this audit.',
  },
  {
    kind: 'treats-unsold',
    match:
      /^tavern #\d+ has had Treats on the shelf and visitors at \d+ places? in reach for \d+ evenings and sold none$/,
    // A place, not only places (the same tavern with one place in reach, after the wishes changed the run).
    // Hazel/year is hazel/village's first 24 days, and with the two new arcs the same tavern's
    // six evenings fall inside them, so the year run shows the same flag.
    run: /^hazel\/(village|year)$|\/village$/,
    why:
      'a limit of the thin Treats want, not a stuck shelf (R3X; hazel/village, traced through tradePass, again at the P7 merge): the ' +
      'tavern pours one flavor at 486 to 544 pennies, and of 14 household-evenings at its three places over the six ' +
      'evenings (11 at the tavern itself, 3 at the pond garden, none at the lantern walk) every one owed under one ' +
      'Treat (at most 80 hundredths, a line accruing 10 to 20 hundredths a day), 1 also held a purse under the ' +
      'price (129 to 242 pennies after the 18:00 shop, and it owed 20), and none had bought at another stop. Purses ' +
      'otherwise ran 825 to 2,126 pennies, so the price was not the limit here. The shelf was stocked and the stops ' +
      'were reached (11 of the 14 got there before 21:00; the other 3 owed under one Treat too). A household buys ' +
      'about every fifth to tenth evening; on the festival evening (day 41), when 13 households owed a full Treat ' +
      'at the festival place the tavern serves, 12 bought (the one that did not had a purse of 8 pennies).',
  },
];

/** Why a flag is a known stand-in's, or null when it is a dead end. */
export function explained(i: Pick<HealthIssue, 'kind' | 'text'>, run = ''): string | null {
  return (
    EXPLAINED.find((e) => e.kind === i.kind && e.match.test(i.text) && (!e.run || e.run.test(run)))?.why ??
    null
  );
}

export interface WishStat {
  template: string;
  offered: number;
  granted: number;
  expired: number;
  /** Let go while its target was not achievable (the last look before it went). */
  expiredUnachievable: number;
  /** Offers by the season they were made in, spring to winter. */
  bySeason: number[];
  /** Seasonal wishes that left with their season (not among `expired`). */
  gone: number;
}

/** One story arc in one run, in run days (1 is the first day; 0 is not yet). */
export interface StoryStat {
  arc: string;
  /** The day the arrival condition first held. */
  ready: number;
  /** The day the character moved in. */
  arrived: number;
  /** The day each step closed, in order (the last one is the finale). */
  steps: number[];
  /** Hours the character waited for a home with the arrival condition holding. */
  waitHours: number;
}

export interface AuditRun {
  seed: string;
  label: string;
  days: number;
  residents: number;
  rank: string;
  wishes: WishStat[];
  /** The story table, one row an arc in content order. */
  stories: StoryStat[];
  /** Hours two or more characters waited for a home at once (the one empty home fought over). */
  storyContested: number;
  issues: HealthIssue[];
  /** Commands the autoplayer kept sending and the sim kept refusing (a stuck player, not a dead end in the game). */
  stuck: StuckCommand[];
  /** Hearth sites left a day with every material in and no work (the player who asked would nudge them). */
  hearthStalled: string[];
}

export interface AuditWarning {
  kind: 'wish-never-granted';
  template: string;
  text: string;
}

export interface AuditResult {
  runs: AuditRun[];
  /** Per template, summed over every run. */
  wishes: WishStat[];
  warnings: AuditWarning[];
  /** Dead-end flags: every health issue of every run, but the explained ones. */
  flags: (HealthIssue & { run: string })[];
  /** Health issues a stand-in still raises (`EXPLAINED`), with why. */
  explained: (HealthIssue & { run: string; why: string })[];
  /** The autoplayer stuck on one refused command, by run; fails the audit like a flag. */
  stuck: (StuckCommand & { run: string })[];
  /** Hearth sites left a day with every material and no work, by run; fails the audit. */
  hearthStalled: { run: string; text: string }[];
}

/**
 * R2E's class check for the Hearth's own sites (a garden bed, a well, a tavern): stricter than the
 * game's site-stalled (two days), a Hearth-lane site with every material in and no work for a whole
 * working day (the builders' hours) is the autoplayer leaving its own piece behind (hazel's garden bed waited 48 hours).
 */
export class HearthSites {
  /** Site id: work done when last seen, and the builders' working hours it has waited since. */
  private readonly seen = new Map<number, [work: number, hours: number]>();
  private lastHour = -1;
  readonly stalled: string[] = [];
  private readonly told = new Set<number>();

  look(w: WorldState): void {
    // Hourly; a working day is the builders' hours (BUILD_HOURS), so a bed stocked at 18:00 is not
    // charged for the night.
    const hour = Math.floor(w.tick / TICKS_PER_HOUR);
    if (hour === this.lastHour) return;
    this.lastHour = hour;
    // In a Hamlet the homes go first and the Hearth's beds wait behind them by design (nudging them
    // there cost hazel a lean day); from Village rank the Hearth puts its own sites first.
    if (!rankAtLeast(w, 'village')) return;
    const h = calendar(w.tick).hour;
    const working = h >= BUILD_HOURS[0] && h < BUILD_HOURS[1];
    for (const b of w.buildings) {
      const c = b.rt?.construction;
      if (b.stage !== 'construction' || !c || b.rt?.paused) continue;
      const def = content.buildingById.get(b.def);
      // Homes are the Ledger's to place (a cottage's def is in the Hearth's lane); the rest are the Hearth's own.
      if (def?.lane !== 'hearth' || def.housing) continue;
      const allIn = c.needs.every((n) => n <= 0);
      const last = this.seen.get(b.id);
      if (!last || last[0] !== c.workDone || !allIn) {
        this.seen.set(b.id, [c.workDone, 0]);
        continue;
      }
      if (working) last[1]++;
      // A site the Hearth put first and still waiting waits on busy builders (the game's own
      // site-stalled, two days, catches that); the autoplayer's fault is a stocked site left un-nudged.
      if (last[1] >= BUILD_HOURS[1] - BUILD_HOURS[0] && !c.priority && !this.told.has(b.id)) {
        this.told.add(b.id);
        this.stalled.push(
          `${b.def} #${b.id} has had every material a working day with no work and was never put first (day ${calendar(w.tick).day})`,
        );
      }
    }
  }
}

/** Watches wishes at each hourly look: new ones are offered; ones that vanish were granted or let go. */
class WishLedger {
  private readonly stats = new Map<string, WishStat>();
  /** Wish id → [template, expiresTick, achievable at the last look]. */
  private readonly live = new Map<number, [string, number, boolean]>();
  private granted = 0;

  private stat(template: string): WishStat {
    let s = this.stats.get(template);
    if (!s)
      this.stats.set(
        template,
        (s = {
          template,
          offered: 0,
          granted: 0,
          expired: 0,
          expiredUnachievable: 0,
          bySeason: [0, 0, 0, 0],
          gone: 0,
        }),
      );
    return s;
  }

  look(w: WorldState): void {
    const now = new Set<number>();
    for (const wish of w.wishes) {
      now.add(wish.id);
      const t = content.wishById.get(wish.template);
      if (!this.live.has(wish.id)) {
        const s = this.stat(wish.template);
        s.offered++;
        s.bySeason[calendar(wish.createdTick).season]!++;
      }
      this.live.set(wish.id, [wish.template, wish.expiresTick, t ? achievable(w, t.target) : true]);
    }
    // Wishes gone since the last look: the sim says how many were granted; the rest were let go.
    let grants = w.stats.wishesGranted - this.granted;
    this.granted = w.stats.wishesGranted;
    for (const [id, [template, expires, ok]] of [...this.live]) {
      if (now.has(id)) continue;
      this.live.delete(id);
      const s = this.stat(template);
      // One that went at or after its expiry faded; otherwise a grant if the sim counted one.
      const t = content.wishById.get(template);
      if (grants > 0 && w.tick < expires) {
        grants--;
        s.granted++;
      } else if (t?.seasons && !t.seasons.includes(calendar(w.tick).season)) {
        // Its season ended at midnight and it left with it.
        s.gone++;
      } else {
        s.expired++;
        if (!ok) s.expiredUnachievable++;
      }
    }
  }

  result(): WishStat[] {
    return [...this.stats.values()].sort((a, b) => a.template.localeCompare(b.template));
  }
}

/** Watches the story rows at each hourly look: when each arc was ready, moved in and closed its steps. */
export class StoryLedger {
  private readonly stats = new Map<string, StoryStat>();
  private lastHour = -1;
  contested = 0;

  look(w: WorldState): void {
    const hour = Math.floor(w.tick / TICKS_PER_HOUR);
    if (hour === this.lastHour) return;
    this.lastHour = hour;
    const day = Math.floor((w.tick + START_HOUR * TICKS_PER_HOUR) / TICKS_PER_DAY) + 1;
    let waiting = 0;
    for (const arc of content.stories) {
      let st = this.stats.get(arc.id);
      if (!st) this.stats.set(arc.id, (st = { arc: arc.id, ready: 0, arrived: 0, steps: [], waitHours: 0 }));
      const s = w.stories.find((x) => x.arc === arc.id);
      if (!s) continue;
      if (!s.residentId) {
        if (!evaluate(w, arc.arrival, {})) continue;
        if (!st.ready) st.ready = day;
        st.waitHours++;
        waiting++;
        continue;
      }
      if (!st.ready) st.ready = day;
      if (!st.arrived) st.arrived = day;
      while (st.steps.length < Math.min(s.step, arc.steps.length)) st.steps.push(day);
    }
    if (waiting >= 2) this.contested++;
  }

  result(): StoryStat[] {
    return content.stories.map(
      (a) => this.stats.get(a.id) ?? { arc: a.id, ready: 0, arrived: 0, steps: [], waitHours: 0 },
    );
  }
}

function playOne(seed: string, days: number, label: string, opts: AutoplayOptions): AuditRun {
  const ledger = new WishLedger();
  const hearthSites = new HearthSites();
  const storyLedger = new StoryLedger();
  const run = autoplay(seed, days, {
    ...opts,
    onHour: (w) => {
      ledger.look(w);
      storyLedger.look(w);
      hearthSites.look(w);
    },
  });
  const last = run.days[run.days.length - 1]!;
  return {
    seed,
    label,
    days,
    residents: last.residents,
    rank: last.rank,
    wishes: ledger.result(),
    stories: storyLedger.result(),
    storyContested: storyLedger.contested,
    issues: run.health,
    stuck: [...stuckCommands(run.decisions), ...heldActions(run.actions)],
    hearthStalled: hearthSites.stalled,
  };
}

export function audit(
  seeds: readonly string[] = DEFAULT_SEEDS,
  days = YEAR_DAYS,
  villageDays = VILLAGE_DAYS,
  villageSeed = VILLAGE_SEED,
  log: (line: string) => void = () => {},
  townDays = 0,
): AuditResult {
  // Every seed plays with the place index verifier on (a writer that forgets to bump throws).
  setPlaceVerify(true);
  const runs: AuditRun[] = [];
  const plan: [string, number, string][] = seeds.map((s) => [s, days, 'year']);
  if (villageDays > 0) plan.push([villageSeed, villageDays, 'village']);
  // And every seed as a newcomer pair plays it (newcomer.ts), where the hands spiral lives.
  for (const s of seeds) plan.push([s, days, 'newcomer']);
  // And the Town, resumed: no seed reaches one in the days above.
  const town = townDays > 0 ? fixtureTown() : undefined;
  if (town) plan.push([town.seed, townDays, 'town']);
  for (const [seed, d, label] of plan) {
    const t0 = performance.now();
    // The tuned pair also reads the story characters' letters (a newcomer pair does not).
    const how: AutoplayOptions =
      label === 'newcomer'
        ? { newcomer: true }
        : label === 'town'
          ? { from: town, village: true, threat: 'standard', storyfolk: true }
          : { storyfolk: true };
    const r = playOne(seed, d, label, how);
    runs.push(r);
    log(
      `${seed.padEnd(7)} ${label.padEnd(7)} ${String(d).padStart(2)} days  ${String(r.residents).padStart(3)} residents  ${r.rank.padEnd(8)} ` +
        `${r.issues.length} issue${r.issues.length === 1 ? '' : 's'}  (${((performance.now() - t0) / 1000).toFixed(0)} s)`,
    );
    for (const i of r.issues) log(`    ${i.kind}: ${i.text}`);
    for (const t of r.hearthStalled) log(`    hearth site stalled: ${t}`);
    for (const s of r.stuck)
      log(`    stuck: ${s.advisor} "${s.label}" refused on ${s.days} days (${s.first} to ${s.last})`);
  }
  const sums = new Map<string, WishStat>();
  for (const r of runs)
    for (const s of r.wishes) {
      const t = sums.get(s.template) ?? {
        template: s.template,
        offered: 0,
        granted: 0,
        expired: 0,
        expiredUnachievable: 0,
        bySeason: [0, 0, 0, 0],
        gone: 0,
      };
      t.gone += s.gone;
      for (let i = 0; i < 4; i++) t.bySeason[i]! += s.bySeason[i]!;
      t.offered += s.offered;
      t.granted += s.granted;
      t.expired += s.expired;
      t.expiredUnachievable += s.expiredUnachievable;
      sums.set(s.template, t);
    }
  const wishes = [...sums.values()].sort((a, b) => a.template.localeCompare(b.template));
  const warnings: AuditWarning[] = wishes
    .filter((s) => s.offered >= NEVER_GRANTED_AFTER && s.granted === 0)
    .map((s) => ({
      kind: 'wish-never-granted',
      template: s.template,
      text: `wish ${s.template} was offered ${s.offered} times and never granted (${s.expired} let go, ${s.expiredUnachievable} while impossible)`,
    }));
  const all = runs.flatMap((r) => r.issues.map((i) => ({ ...i, run: `${r.seed}/${r.label}` })));
  const flags = all.filter((i) => !explained(i, i.run));
  const known = all.flatMap((i) => {
    const why = explained(i, i.run);
    return why ? [{ ...i, why }] : [];
  });
  const stuck = runs.flatMap((r) => r.stuck.map((s) => ({ ...s, run: `${r.seed}/${r.label}` })));
  const hearthStalled = runs.flatMap((r) =>
    r.hearthStalled.map((text) => ({ run: `${r.seed}/${r.label}`, text })),
  );
  return { runs, wishes, warnings, flags, explained: known, stuck, hearthStalled };
}

/** The wish table by season: offers per template in each season, and the distinct templates heard. */
export function formatSeasons(title: string, wishes: readonly WishStat[]): string[] {
  const lines = [
    '',
    `Wishes by season (${title})`,
    'template                      spring summer autumn winter',
  ];
  const distinct = [0, 0, 0, 0];
  for (const s of wishes) {
    s.bySeason.forEach((n, i) => {
      if (n > 0) distinct[i]!++;
    });
    lines.push(`${s.template.padEnd(29)} ${s.bySeason.map((n) => String(n).padStart(6)).join(' ')}`);
  }
  lines.push(`${'distinct templates'.padEnd(29)} ${distinct.map((n) => String(n).padStart(6)).join(' ')}`);
  return lines;
}

/** The story table: per run and arc, the day it was ready, moved in and closed each step (. is not yet). */
export function formatStories(runs: readonly AuditRun[]): string[] {
  const d = (n: number | undefined) => (n ? String(n) : '.').padStart(3);
  const lines = [
    '',
    'Stories (run days; the last step is the finale)',
    'run              arc         ready  in wait(h) steps',
  ];
  for (const run of runs) {
    for (const s of run.stories) {
      const total = content.storyById.get(s.arc)?.steps.length ?? 0;
      const steps = Array.from({ length: total }, (_, i) => d(s.steps[i])).join('');
      lines.push(
        `${`${run.seed}/${run.label}`.padEnd(16)} ${s.arc.padEnd(11)} ${d(s.ready)}  ${d(s.arrived)} ${String(s.waitHours).padStart(7)} ${steps}`,
      );
    }
    lines.push(
      `${`${run.seed}/${run.label}`.padEnd(16)} two or more waiting for one home: ${run.storyContested} h`,
    );
  }
  return lines;
}

export function formatSummary(r: AuditResult): string {
  const lines: string[] = [
    '',
    'Wishes by template (all runs)',
    'template                      offered granted expired impossible gone',
  ];
  for (const s of r.wishes)
    lines.push(
      `${s.template.padEnd(29)} ${String(s.offered).padStart(7)} ${String(s.granted).padStart(7)} ${String(s.expired).padStart(7)} ${String(s.expiredUnachievable).padStart(10)} ${String(s.gone).padStart(4)}`,
    );
  lines.push(...formatSeasons('all runs', r.wishes));
  for (const run of r.runs)
    if (run.label === 'village') lines.push(...formatSeasons(`${run.seed}/${run.label}`, run.wishes));
  lines.push(...formatStories(r.runs));
  lines.push('', 'Summary', 'run              days residents rank     flags');
  for (const run of r.runs)
    lines.push(
      `${`${run.seed}/${run.label}`.padEnd(16)} ${String(run.days).padStart(4)} ${String(run.residents).padStart(9)} ${run.rank.padEnd(8)} ${run.issues.length}`,
    );
  for (const w of r.warnings) lines.push(`warning  ${w.kind}: ${w.text}`);
  for (const e of r.explained) lines.push(`explained  ${e.run} ${e.kind}: ${e.text} (${e.why})`);
  for (const s of r.stuck)
    lines.push(
      `stuck  ${s.run} ${s.advisor}: "${s.label}" refused on ${s.days} days (${s.first} to ${s.last}; ${STUCK_DAYS}+ fails)`,
    );
  for (const h of r.hearthStalled) lines.push(`hearth site stalled  ${h.run} ${h.text}`);
  const bad = r.flags.length + r.stuck.length + r.hearthStalled.length;
  lines.push(
    bad
      ? `FAIL: ${r.flags.length} dead-end flags, ${r.stuck.length} stuck commands, ${r.hearthStalled.length} Hearth sites stalled`
      : 'PASS: no dead-end flags, no stuck commands, no Hearth site stalled',
  );
  return lines.join('\n');
}

if (process.argv[1]?.endsWith('audit.ts')) {
  // AUDIT_ONLY=village plays the Village run alone (the wishes' year: AUDIT_VILLAGE_DAYS=68), and
  // AUDIT_ONLY=town the Town's.
  const villageOnly = process.env.AUDIT_ONLY === 'village';
  const seeds = villageOnly ? [] : process.argv.length > 2 ? process.argv.slice(2) : DEFAULT_SEEDS;
  const days = Number(process.env.AUDIT_DAYS ?? YEAR_DAYS);
  const townOnly = process.env.AUDIT_ONLY === 'town';
  const villageDays = townOnly ? 0 : Number(process.env.AUDIT_VILLAGE_DAYS ?? VILLAGE_DAYS);
  const townDays = villageOnly ? 0 : Number(process.env.AUDIT_TOWN_DAYS ?? TOWN_DAYS);
  const result = audit(townOnly ? [] : seeds, days, villageDays, VILLAGE_SEED, console.log, townDays);
  console.log(formatSummary(result));
  if (process.env.AUDIT_JSON) writeFileSync(process.env.AUDIT_JSON, `${JSON.stringify(result, null, 2)}\n`);
  process.exit(result.flags.length || result.stuck.length || result.hearthStalled.length ? 1 : 0);
}
