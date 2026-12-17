import { expect, test } from '@playwright/test';
import { HAMLET_QUERY, waitLive } from './helpers';

// P12H: New Valley deals three valleys that differ in lean; the arrow keys move between the cards,
// Enter picks, and the valley founded has the card's seed and lean.
test('a picked valley founds with its seed and lean, picked by keyboard', async ({ page }) => {
  await page.route('**/api/**', (route) => route.abort());
  await page.goto(`/${HAMLET_QUERY}`);
  await page.getByTestId('new-solo').click();
  const cards = page.locator('[data-testid^="valley-card-"]');
  await expect(cards).toHaveCount(3);
  const leans = await cards.evaluateAll((els) => els.map((e) => e.getAttribute('data-lean')));
  expect(new Set(leans).size).toBe(3);
  await expect(page.getByTestId('valley-pick-note')).toContainText('no lean');

  // Arrow keys move focus along the cards; Enter picks the one in focus.
  await page.getByTestId('valley-card-0').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('valley-card-1')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('valley-card-1')).toHaveAttribute('aria-checked', 'true');
  const seed = await page.getByTestId('valley-card-1').getAttribute('data-seed');
  const lean = await page.getByTestId('valley-card-1').getAttribute('data-lean');

  // Drawing three more deals three fresh ones, still one of each lean.
  await page.getByTestId('valley-deal').click();
  const again = await cards.evaluateAll((els) => els.map((e) => e.getAttribute('data-lean')));
  expect(new Set(again).size).toBe(3);
  await expect(page.locator('[data-testid^="valley-card-"][aria-checked="true"]')).toHaveCount(0);

  // Pick again and found: the valley carries the card's seed and lean.
  const card = page.getByTestId('valley-card-2');
  const pick = { seed: await card.getAttribute('data-seed'), lean: await card.getAttribute('data-lean') };
  expect(pick.seed === seed && pick.lean === lean).toBe(false);
  await card.click();
  await page.getByTestId('found-valley').click();
  await waitLive(page);
  expect(
    await page.evaluate(() => {
      const q = window.__qoti as unknown as {
        mirror(): { settings: { value: { lean?: string } } } | null;
      };
      return q.mirror()!.settings.value.lean;
    }),
  ).toBe(pick.lean);
  // The seed is the card's: the valleys list keeps it beside the valley.
  await expect
    .poll(() =>
      page.evaluate(
        () => (JSON.parse(localStorage.getItem('qoti.recent') ?? '[]') as { seed?: string }[])[0]?.seed,
      ),
    )
    .toBe(pick.seed);
});
