// What the Town's specs share: the debug fixture's address (app/townFixture.ts), the loose hook
// they read, and a picture taker that only writes when TOWN_SHOTS is set.
import type { Page } from '@playwright/test';
import { SHOTS_DIR, waitLive } from './helpers';

export type TownStage = 'posted' | 'claimed' | 'running' | 'sealed';

/** The grown village at a point of the Town's story; options ride after commas. */
export const townQuery = (stage: TownStage, ...options: string[]): string =>
  `/?debug&clean&quality=low&noguide&fixture=grown&town=${[stage, ...options].join(',')}`;

export interface TownHook {
  clock(): { tick: number } | null;
  openPanel(id: string | null): void;
  setLens(lens: 'hearth' | 'ledger'): void;
  setHour(hour: number | null): void;
  focusTile(x: number, z: number, dist?: number): void;
  buildingsOf(def: string): number[];
  screenOf(x: number, z: number): { x: number; y: number } | null;
  ui(): Record<string, { value: unknown }> | null;
  mirror(): {
    buildings: Map<number, { x: number; z: number }>;
    districts: {
      value: {
        id: number;
        name: string;
        tiles: number;
        policy?: string | null;
        style?: string | null;
        restyle?: { done: number; left: number };
      }[];
    };
    agreements: { value: { id: number; status: string; delivered: number }[] };
    era: { value: { now: string } | null };
  } | null;
}

export const q = (): TownHook => window.__qoti as unknown as TownHook;

/** Opens the fixture alone (no relay) and waits for the valley. */
export async function openTown(page: Page, stage: TownStage, ...options: string[]): Promise<void> {
  await page.route('**/api/**', (route) => route.abort());
  await page.goto(townQuery(stage, ...options));
  await waitLive(page);
}

/** A picture for the pull request, only when TOWN_SHOTS is set (never in the tree). */
export async function townShot(page: Page, name: string): Promise<void> {
  if (!process.env.TOWN_SHOTS) return;
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${SHOTS_DIR}/town-${name}.jpg`, type: 'jpeg', quality: 85 });
}

/** The same card by day and by lamplight, in the lens it is in. */
export async function dayAndLamplight(page: Page, name: string): Promise<void> {
  if (!process.env.TOWN_SHOTS) return;
  await page.evaluate(() => window.__qoti.setHour(12));
  await townShot(page, `${name}-day`);
  await page.evaluate(() => window.__qoti.setHour(21));
  await townShot(page, `${name}-lamplight`);
  await page.evaluate(() => window.__qoti.setHour(null));
}
