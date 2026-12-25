import { expect, test } from '@playwright/test';
import { DEBUG_QUERY, waitLive } from './helpers';

// What a valley keeps for its builders. A note to the builders (F8, or the menu) goes with a
// picture of the view, the camera, the turn and the seat; an error the game did not catch puts up a
// calm card with a way on, and is kept with the valley too (docs/spec/21-networking-and-saves.md,
// Reports).
test(
  'a note to the builders and a passing error are kept with the valley',
  { tag: '@smoke' },
  async ({ page }) => {
    test.setTimeout(240_000);
    await page.goto(`/${DEBUG_QUERY}`);
    await page.getByTestId('new-online').click();
    await page.getByTestId('found-valley').click();
    await waitLive(page);
    await page.getByRole('button', { name: 'Done', exact: true }).click();

    // The note: F8, one line, Send.
    await page.keyboard.press('F8');
    await expect(page.getByTestId('builder-note')).toBeVisible();
    await page.getByTestId('builder-note-text').fill('The mill sails spin backwards, and I mind');
    await page.getByTestId('builder-note-send').click();
    await expect(page.getByTestId('builder-note')).toBeHidden({ timeout: 60_000 });
    await expect(page.getByText('Sent. The builders will read it')).toBeVisible();

    const notes = await page.evaluate(async () =>
      (await window.__qoti.reports())?.filter((r) => r.kind === 'note'),
    );
    expect(notes).toHaveLength(1);
    const note = notes![0]!;
    expect(note.text).toBe('The mill sails spin backwards, and I mind');
    expect(note.seat).toBe(0);
    expect(String(note.picture)).toMatch(/^data:image\/jpeg;base64,/);
    expect(note.camera).toMatchObject({ x: expect.any(Number), distance: expect.any(Number) });
    expect(note.turn).toBeGreaterThan(0);

    // Standing where the note was written puts the camera back exactly.
    const camera = note.camera as { x: number; z: number; yaw: number; pitch: number; distance: number };
    await page.evaluate((v) => window.__qoti.view({ ...v, x: v.x + 3 }), camera);
    const moved = await page.evaluate((v) => window.__qoti.view(v), camera);
    expect(moved).toEqual(camera);

    // The menu has the same door.
    await page.getByTestId('menu-open').click();
    await page.getByTestId('builder-note-open').click();
    await expect(page.getByTestId('builder-note')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('builder-note')).toBeHidden();

    // A passing error: the card waits in a corner, the valley plays on, and the report is kept.
    await page.evaluate(() => {
      setTimeout(() => {
        throw new Error('A test of the crash card');
      }, 0);
    });
    const card = page.getByTestId('crash-card');
    await expect(card).toBeVisible();
    await expect(card).toContainText('Something came loose');
    await expect(card).toContainText('A note about it has gone to the builders.');
    await page.getByTestId('crash-carry-on').click();
    await expect(card).toBeHidden();
    const crashes = await page.evaluate(async () =>
      (await window.__qoti.reports())?.filter((r) => r.kind === 'crash'),
    );
    expect(crashes).toHaveLength(1);
    expect(crashes![0]).toMatchObject({
      where: 'window',
      message: 'Error: A test of the crash card',
      seat: 0,
    });
    expect(String(crashes![0]!.stack)).toContain('A test of the crash card');
  },
);
