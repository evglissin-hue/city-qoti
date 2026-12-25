import { expect, test } from '@playwright/test';
import { HAMLET_QUERY, waitLive } from './helpers';

// New Valley deals three valleys that differ in lean, with an ordinary one beside them that stands until a card is
// picked. The arrow keys go through the four, Enter picks, the sheet under them reads out the one looked at, the
// button says what it founds, and the valley founded has the card's seed and lean.
test('a picked valley founds with its seed and lean, picked by keyboard', async ({ page }) => {
  await page.route('**/api/**', (route) => route.abort());
  await page.goto(`/${HAMLET_QUERY}`);
  await page.getByTestId('new-solo').click();
  await page.mouse.move(2, 2);
  const cards = page.locator('[data-testid^="valley-card-"]');
  const sheet = page.getByTestId('valley-sheet');
  const found = page.getByTestId('found-valley');
  await expect(cards).toHaveCount(3);
  const leans = await cards.evaluateAll((els) => els.map((e) => e.getAttribute('data-lean')));
  expect(new Set(leans).size).toBe(3);
  await expect(page.getByTestId('valley-none')).toHaveAttribute('aria-checked', 'true');
  await expect(sheet).toHaveAttribute('data-lean', 'ordinary');
  await expect(found).toHaveText('Found Qoti in an ordinary valley');

  // The surveyor is back from all three: a map on every stamp, and marks for the five things he counts.
  for (const card of await cards.all()) {
    await expect(card.locator('.tf-valley-map')).toHaveClass(/is-ready/);
    const marks = await card.locator('.tf-survey-mark').evaluateAll((els) => els.map((e) => e.dataset.marks));
    expect(marks).toHaveLength(5);
    for (const n of marks) expect(Number(n)).toBeGreaterThanOrEqual(1);
  }

  // Arrow keys move focus along the cards; the sheet reads out the one in focus, and Enter picks it.
  await page.getByTestId('valley-card-0').focus();
  await page.keyboard.press('ArrowRight');
  const second = page.getByTestId('valley-card-1');
  await expect(second).toBeFocused();
  await expect(sheet).toHaveAttribute('data-lean', leans[1]!);
  await expect(found).toHaveText('Found Qoti in an ordinary valley');
  await page.keyboard.press('Enter');
  await expect(second).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('valley-none')).toHaveAttribute('aria-checked', 'false');
  const name = (await second.locator('.tf-valley-card-name').innerText()).replace(/^in /, '');
  await expect(found).toHaveText(`Found Qoti in ${name}`);
  const seed = await second.getAttribute('data-seed');
  const lean = await second.getAttribute('data-lean');

  // Past the last card is the ordinary valley, so a pick can be taken back.
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('valley-none')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page.locator('[data-testid^="valley-card-"][aria-checked="true"]')).toHaveCount(0);
  await second.click();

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
  await found.click();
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

test('More folds out over the cards and away again, and everything stays in reach of a laptop', async ({
  page,
}) => {
  // A small laptop with the browser's own bars, and a big window: nothing to scroll for in either.
  for (const size of [
    { width: 1280, height: 720 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(size);
    await page.goto('/?quality=low');
    await page.getByTestId('new-solo').click();
    for (const id of ['valley-card-0', 'valley-card-2', 'valley-none', 'town-name', 'found-valley'])
      await expect(page.getByTestId(id), `${id} at ${size.width}`).toBeInViewport({ ratio: 1 });
    const seed = page.getByTestId('seed');
    await expect(seed).toBeHidden();
    await page.locator('.tf-more-options summary').click();
    await expect(seed).toBeInViewport({ ratio: 1 });
    await expect(page.getByTestId('threat-standard')).toBeInViewport({ ratio: 1 });
    // The first Escape folds the leaf; the step, and what was typed on it, stay.
    await seed.fill('typed');
    await page.keyboard.press('Escape');
    await expect(seed).toBeHidden();
    await expect(page.getByTestId('found-valley')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('new-solo')).toBeVisible();
  }
});
