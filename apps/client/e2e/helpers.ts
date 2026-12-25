import { fileURLToPath } from 'node:url';
import { expect, type Locator, type Page } from '@playwright/test';
import { toolGroups } from '../src/ui/toolGroups';

/**
 * Where specs save their pictures: ignored by git and uploaded by CI with the Playwright report.
 * Screenshots go on the pull request, never in the tree (`docs/build/screenshots/README.md`).
 */
export const SHOTS_DIR = fileURLToPath(new URL('../test-results/shots', import.meta.url));

/** The window.__qoti debug hook (see src/app/debug.ts), typed loosely for tests. */
export interface QotiHook {
  status(): string;
  counts(): { buildings: number; decor: number; notes: number; trees: number; roads: number } | null;
  lastTurn(): number;
  clock(): { tick: number; speed: number } | null;
  lastHash(): { t: number; h: string } | null;
  hashAt(t: number): string | null;
  lastSubmitAt(): number;
  seenSince(kind: string, since: number): number | null;
  screenOf(x: number, z: number): { x: number; y: number } | null;
  screenOfFp(fx: number, fz: number): { x: number; y: number } | null;
  findBuildingSpot(
    def: string,
    rot?: number,
    uncovered?: boolean,
  ): { x: number; z: number; tile: [number, number] } | null;
  findOpenGround(n?: number): { from: [number, number]; to: [number, number] } | null;
  findDecorSpot(def: string): { fx: number; fz: number; tile: [number, number] } | null;
  findRoadRun(len: number): [number, number][] | null;
  runGolden(script: unknown): Promise<string>;
  runSnapshot(data: string, to: number): Promise<string>;
  resyncs(): number;
  corrupt(): void;
  mode(): string | null;
  residentIds(): number[];
  buildingsOf(def: string): number[];
  select(sel: { kind: string; id: number | string } | null): void;
  undoSize(): number;
  valleyId(): string | null;
  setHour(hour: number | null): void;
  ui(): Record<string, { value: unknown }> | null;
  showSeasonCard(): boolean;
  edition(): boolean;
  eveningAt(x: number, z: number): boolean;
  roadAt(x: number, z: number): number;
  /** The building on a tile, 0 for none. */
  occupantAt(x: number, z: number): number;
  places(): {
    id: string;
    name: string;
    tile: number;
    tiles: number[];
    members: number[];
    source: string;
    /** The place's draw (PlaceView.draw): 0 for the sim's own places before an evening, above 0 in the mocks. */
    draw: number;
    /** Its supplied pieces by kind (absent before R3A, or the R3 mocks). */
    supplies?: unknown[];
  }[];
  gaps(): { open: { id: number; tile: number; text: string }[]; closed: { id: number }[] } | null;
  focusTile(x: number, z: number, distance?: number): void;
  setLens(lens: 'hearth' | 'ledger'): void;
  submit(cmd: unknown): number;
  undo(): void;
  openPanel(id: string | null): void;
  setUi(name: string, value: unknown): void;
  businesses(): { id: number; masterId?: number; apprentices?: number[]; graceDays?: number }[];
  supplies(): { candles: number[]; lamplighters: { jobs: number; held: number[] } } | null;
  /** Which ground layer shows: a line of the card on the table, an inspector's own picture or a Thread's route. */
  groundHighlight(): 'card' | 'inspector' | 'thread' | null;
  /** A cider's door pairs recorded in the real sim; null when the valley lacks a piece of it. */
  threadScene(): { press: number; place: string; placeName: string; at: [number, number] } | null;
  // What the valley keeps for its builders, and the camera's view (read, or set to a note's).
  reports(): Promise<{ kind: string; seat: number; [k: string]: unknown }[] | null>;
  view(v?: {
    x: number;
    z: number;
    yaw: number;
    pitch: number;
    distance: number;
  }): { x: number; z: number; yaw: number; pitch: number; distance: number } | null;
  audio: {
    state(): string;
    gains(): { music: number; ambience: number; effects: number } | null;
    playing(): {
      music: string;
      track: string | null;
      recorded: boolean;
      ambience: { id: string; gain: number; pan: number; recorded: boolean }[];
      /** The recorded shots decoded and ready. */
      shots: string[];
    } | null;
    cost(): number;
    pending(): number;
    cue(id: string): void;
  };
}

declare global {
  interface Window {
    __qoti: QotiHook;
  }
}

/** I0 specs play creative (sandbox) valleys; HAMLET_QUERY starts standard ones. */
export const DEBUG_QUERY = '?debug&quality=low&creative';
/** Without the first days guide, whose first letter would sit over the valley. */
export const HAMLET_QUERY = '?debug&quality=low&noguide';
/** A standard valley with the first days guide, as New valley makes it by default. */
export const GUIDE_QUERY = '?debug&quality=low';

/** The feed, which is the back of the card on the table: turns the card over if it lies face up. */
export async function openFeed(page: Page): Promise<Locator> {
  const feed = page.getByTestId('alerts');
  if (!(await feed.isVisible())) await page.getByTestId('card-turn').click();
  await expect(feed).toBeVisible();
  return feed;
}

export async function waitLive(page: Page): Promise<void> {
  // A joiner catching up beside a partner's page, both drawing in software on a 2-core CI
  // runner, can take two minutes.
  await page.waitForFunction(() => window.__qoti?.status() === 'live', null, { timeout: 240_000 });
}

export async function counts(page: Page) {
  const c = await page.evaluate(() => window.__qoti.counts());
  if (!c) throw new Error('No valley loaded');
  return c;
}

export async function screenOf(page: Page, tile: [number, number]): Promise<{ x: number; y: number }> {
  const p = await page.evaluate(([x, z]) => window.__qoti.screenOf(x, z), tile);
  if (!p) throw new Error(`Tile ${tile.join(',')} is off screen`);
  return p;
}

/** Drags the left mouse button from one tile center to another. */
export async function dragTiles(page: Page, from: [number, number], to: [number, number]): Promise<void> {
  const a = await screenOf(page, from);
  const b = await screenOf(page, to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 10 });
  await page.mouse.up();
}

/** Clicks at a tile center after hovering it, as a player would. */
export async function clickTile(page: Page, tile: [number, number]): Promise<void> {
  const p = await screenOf(page, tile);
  await page.mouse.move(p.x, p.y, { steps: 4 });
  await page.mouse.click(p.x, p.y);
}

/** Waits until both pages have reported a hash for the same turn at or after `fromTurn`, and returns both. */
export async function hashesAt(
  a: Page,
  b: Page,
  fromTurn: number,
): Promise<{ t: number; a: string; b: string }> {
  const t = Math.ceil(fromTurn / 50) * 50;
  await expect
    .poll(
      async () => {
        const ha = await a.evaluate((turn) => window.__qoti.hashAt(turn), t);
        const hb = await b.evaluate((turn) => window.__qoti.hashAt(turn), t);
        return ha !== null && hb !== null;
      },
      { timeout: 40_000 },
    )
    .toBe(true);
  return {
    t,
    a: (await a.evaluate((turn) => window.__qoti.hashAt(turn), t))!,
    b: (await b.evaluate((turn) => window.__qoti.hashAt(turn), t))!,
  };
}

/**
 * Takes a tool out from the bottom bar. A tool in a group (Roads, Land, Decor, Nature, Plans)
 * is on its group's shelf, so the group's button comes first.
 */
export async function takeTool(page: Page, id: string): Promise<void> {
  const own = page.getByTestId(`tool-${id}`);
  if (!(await own.isVisible())) {
    const group = toolGroups.find((g) => g.members.some(([tool]) => tool === id));
    if (!group) throw new Error(`tool ${id} is in no group and not on the bar`);
    const opener = page.getByTestId(`tool-group-${group.id}`);
    // (The second seat starts in the Ledger, and half the tools are the Hearth's.)
    if (group.lens !== 'shared' && !(await opener.isVisible()))
      await page.getByTestId(`lens-${group.lens}`).click();
    await opener.click();
  }
  if ((await own.getAttribute('aria-pressed')) !== 'true') await own.click();
}

/**
 * Opens a book from the Books shelf. A book with nothing in it yet is off the shelf, so
 * this opens it the way a link would (the same call the game's chips make).
 */
export async function openBook(page: Page, id: string): Promise<void> {
  await page.getByTestId('books').click();
  const tile = page.getByTestId(`book-${id}`);
  if (
    await tile.waitFor({ timeout: 5000 }).then(
      () => true,
      () => false,
    )
  ) {
    await tile.click();
    return;
  }
  await page.getByTestId('books').click();
  await page.evaluate((book) => window.__qoti.openPanel(book), id);
}
