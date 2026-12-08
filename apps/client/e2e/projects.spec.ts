import { expect, test } from '@playwright/test';
import { clickTile, openBook, waitLive } from './helpers';

// P7I: the player's side of the Village projects. In the grown village (a Village), the Projects book
// lists the four; Start on the village sign takes the placement ghost, a click on open ground sends
// project.start, and the book comes back showing the sign under way, with its first stage's stacks
// and the Hearth's work-day button waiting on the materials.

const QUERY = '?debug&clean&quality=low&noguide&fixture=grown';

test('the village sign: open the book, choose a site, see it under way', async ({ page }) => {
  test.setTimeout(240_000);
  await page.route('**/api/**', (route) => route.abort());
  await page.goto(`/${QUERY}`);
  await waitLive(page);

  await openBook(page, 'projects');
  const book = page.getByTestId('projects');
  await expect(book).toBeVisible();
  await expect(page.getByTestId('project-village-sign')).toHaveAttribute('data-status', 'open');
  for (const id of ['barn-raising', 'bandstand', 'beacon'])
    await expect(page.getByTestId(`project-${id}`)).toHaveAttribute('data-status', 'waiting');

  // Start picks the placement tool and steps the book aside, so the ground is clear to click.
  await page.getByTestId('project-start-village-sign').click();
  await expect(book).toBeHidden();
  const spot = await page.evaluate(() => window.__qoti.findBuildingSpot('village-sign', 0));
  expect(spot).not.toBeNull();
  await clickTile(page, spot!.tile);

  // The sim accepts it; the book opens on the card, now under way, and nothing else can start.
  await expect(page.getByTestId('projects')).toBeVisible();
  await expect(page.getByTestId('project-village-sign')).toHaveAttribute('data-status', 'underway');
  await expect(page.getByTestId('project-underway-village-sign')).toBeVisible();
  const under = page.getByTestId('project-underway-village-sign');
  await expect(under.getByTestId('stage-0')).toContainText('Pegs and string');
  await expect(page.getByTestId('project-hearth')).toContainText('The Hearth calls the work days');
  await expect(page.getByTestId('project-workday')).toBeDisabled();
  await expect(page.getByTestId('project-barn-raising')).toHaveAttribute('data-status', 'waiting');

  // Calling it off asks first, and the site goes.
  await page.getByTestId('project-cancel').click();
  await expect(page.getByTestId('confirm')).toContainText('What was delivered goes back to the stores.');
  await page.getByTestId('confirm-ok').click();
  await expect(page.getByTestId('project-village-sign')).toHaveAttribute('data-status', 'open');
});
