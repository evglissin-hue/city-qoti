import { expect, test } from '@playwright/test';
import { HAMLET_QUERY, waitLive } from './helpers';

// R1C: the Purse and Businesses books, and a trade pinned from the book and the inspector.

const VILLAGE_QUERY = '?debug&quality=low&noguide&fixture=village';

test('the Purse and Businesses books open, and a trade can be pinned and let go', async ({ page }) => {
  test.setTimeout(120_000);
  await page.route('**/api/**', (route) => route.abort());
  await page.goto(`/${VILLAGE_QUERY}`);
  await waitLive(page);
  await page.getByTestId('lens-ledger').click();

  // The Purse: tax and wages take, on the Taxes and wages tab.
  await page.keyboard.press('p');
  await expect(page.getByTestId('purse')).toBeVisible();
  await page.getByTestId('purse-taxes').click();
  await page.getByTestId('tax-15').click();
  await expect(page.getByTestId('tax-15')).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('wage-90').click();
  await expect(page.getByTestId('wage-90')).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('purse')).toHaveCount(0);

  // Businesses: the fixture's bakery is listed, a click selects it, and the pin toggles.
  await page.keyboard.press('l');
  await expect(page.getByTestId('businesses')).toBeVisible();
  const row = page.getByTestId('businesses').locator('.business-row', { hasText: 'Baker' }).first();
  await expect(row).toContainText('hands');
  const pin = row.locator('button.pin');
  await expect(pin).toHaveAttribute('aria-pressed', 'false');
  await pin.click();
  await expect(pin).toHaveAttribute('aria-pressed', 'true');
  await row.locator('.business-main').click();
  await expect(page.getByTestId('building-inspector')).toBeVisible();
  // P4A: the card's pin is one of its glyph buttons.
  const inspectorPin = page.getByTestId('building-inspector').locator('.panel-actions button.pin');
  await expect(inspectorPin).toHaveAttribute('aria-pressed', 'true');
  await inspectorPin.click();
  await expect(inspectorPin).toHaveAttribute('aria-pressed', 'false');
});

// P8C: a fresh valley's shelves are small, and the closed Shops zone points at the Market Stall.
test('day one: three or four books a lens, no building twice, Shops points at the stall', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.route('**/api/**', (route) => route.abort());
  await page.goto(`/${HAMLET_QUERY}`);
  await page.getByTestId('new-solo').click();
  await page.getByTestId('found-valley').click();
  await waitLive(page);

  // The Hearth's Books shelf: its own two, the Pattern Book among the town's.
  await page.getByTestId('lens-hearth').click();
  await page.getByTestId('books').click();
  // Wishes, the Chronicle and the Pattern Book; a first plaque may have turned up by now.
  await expect(page.locator('[data-testid^="book-"]')).not.toHaveCount(0);
  expect(await page.locator('[data-testid^="book-"]').count()).toBeLessThanOrEqual(4);
  await expect(page.getByTestId('book-wishes')).toBeVisible();
  await expect(page.getByTestId('book-field-guide')).toHaveCount(0);
  await page.getByTestId('books').click();
  // The Hearth's picker: Places first, the Cottage by hand, and no market stall.
  await page.getByTestId('tool-building').click();
  await expect(page.getByTestId('picker-head')).toContainText('grow on the Ledger');
  await expect(page.getByTestId('variant-well')).toBeVisible();
  await expect(page.getByTestId('variant-market-stall')).toHaveCount(0);
  await page.getByTestId('tool-building').click();

  await page.getByTestId('lens-ledger').click();
  await page.getByTestId('books').click();
  await expect(page.locator('[data-testid^="book-"]')).toHaveCount(4);
  await page.getByTestId('books').click();
  await page.getByTestId('tool-building').click();
  await expect(page.getByTestId('shops-closed')).toContainText('Market Stall does the selling');
  await page.getByTestId('brush-shops').click();
  // Specialized opens with the stall in view; no building tool was taken up.
  await expect(page.getByTestId('variant-market-stall')).toBeVisible();
  await expect(page.getByTestId('variant-well')).toHaveCount(0);
  await expect(page.getByTestId('variant-cottage')).toHaveCount(0);
});
