import { expect, test, type Page } from '@playwright/test';
import { openTown, townShot, type TownHook } from './town';

// Guests at the inn, from the player's chair, on the sim's own evening: a Town with an inn (the debug
// fixture stands one by the Town Hall and plays the sim on to ten the next night) has taken guests at
// four in the afternoon; the inn's inspector says how many are staying, and the place they stopped at
// and the evening edition say they were out. A day on screen takes a quarter of an hour on a machine
// that draws in software, so the day is played in the fixture and the page opens on its evening.

interface Guests extends TownHook {
  mirror(): ReturnType<TownHook['mirror']> & {
    tourism: { value: { guests: number; rooms: number } | null };
    places: { value: { id: string; guests?: number[] }[] } | Map<string, { id: string; guests?: number[] }>;
  };
  edition(): boolean;
  select(sel: { kind: string; id: number | string } | null): void;
}

const staying = (page: Page) =>
  page.evaluate(() => (window.__qoti as unknown as Guests).mirror()?.tourism.value?.guests ?? 0);

const stoppedAt = (page: Page) =>
  page.evaluate(() => {
    const places = (window.__qoti as unknown as Guests).mirror()!.places;
    const list = 'value' in places ? places.value : [...places.values()];
    return list.find((p) => (p.guests?.[p.guests.length - 1] ?? 0) > 0)?.id ?? null;
  });

test('guests take rooms at the inn and are out on the round that evening', async ({ page }) => {
  test.setTimeout(420_000);
  await openTown(page, 'claimed', 'inn', 'evening', 'stopped');
  const inn = await page.evaluate(() => (window.__qoti as unknown as Guests).buildingsOf('inn')[0] ?? null);
  expect(inn).not.toBeNull();

  // The coach set them down at four: the inn's inspector says who is staying.
  await expect.poll(() => staying(page)).toBeGreaterThan(0);
  await page.evaluate(
    (id) => (window.__qoti as unknown as Guests).select({ kind: 'building', id: id! }),
    inn,
  );
  const line = page.getByTestId('town-inn');
  await expect(line).toBeVisible();
  await expect(line).toContainText(/guest/i);
  await townShot(page, 'inn-guests');

  // A place they stopped at this evening says so on its card.
  await expect.poll(() => stoppedAt(page)).not.toBeNull();
  const place = (await stoppedAt(page))!;
  await page.evaluate((id) => (window.__qoti as unknown as Guests).select({ kind: 'place', id }), place);
  await expect(page.getByTestId('place-guests')).toContainText(/inn's guests? stopped by/i);
  await townShot(page, 'place-guests');

  // And the evening edition counts them apart from the town's own folk.
  expect(await page.evaluate(() => (window.__qoti as unknown as Guests).edition())).toBe(true);
  await expect(page.getByTestId('edition')).toContainText(/from the inn/i);
  await townShot(page, 'edition-guests');
});
