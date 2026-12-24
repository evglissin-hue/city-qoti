import { expect, test, type Page } from '@playwright/test';
import type { DuetsView } from '../../../packages/sim/src/contracts/duets';
import { hashesAt, SHOTS_DIR, waitLive } from './helpers';

// Something that takes two, by two (docs/spec/23-two-at-the-table.md, 8): one founder takes a rope, the other
// is told and takes the other end, they haul on the word, and the same plate stands in both their valleys.

const QUERY = '?debug&clean&quality=low&noguide';

test.afterEach(async ({ browser }) => {
  for (const c of browser.contexts()) await c.close();
});

interface Hook {
  mirror(): { duets: { value: DuetsView | null }; lastTurn: { value: number } };
}
const duets = (page: Page) =>
  page.evaluate(() => (window.__qoti as unknown as Hook).mirror().duets.value as DuetsView | null);

/** A hand that hauls on the word: a page drawn in software shows a founder three frames a second. */
async function haul(page: Page): Promise<void> {
  await page.evaluate(() => {
    let answered = -1;
    setInterval(() => {
      const m = (window.__qoti as unknown as Hook).mirror();
      const d = m.duets.value?.now;
      if (!d || d.act !== 'frame' || d.count < 0 || d.call < 0 || answered === d.data[1]) return;
      const count = d.count + Math.max(0, m.lastTurn.value - d.turn);
      if (count < d.call) return;
      answered = d.data[1]!;
      for (const type of ['keydown', 'keyup'])
        document.body.dispatchEvent(new KeyboardEvent(type, { key: ' ', bubbles: true, cancelable: true }));
    }, 30);
  });
}

test('two browsers raise the frame', async ({ browser }) => {
  test.setTimeout(900_000);
  const size = { viewport: { width: 960, height: 600 } };
  const a = await (await browser.newContext(size)).newPage();
  // The small village: drawn in software, a grown one leaves its page no time to answer the relay.
  await a.goto(`/${QUERY}&fixture=village&duet=frame`);
  await waitLive(a);
  await a.getByTestId('speed-0').click();
  await a.getByTestId('menu-open').click();
  await a.getByTestId('settings-open').click();
  await a.getByTestId('move-online').click();
  await a.getByTestId('move-online-yes').click();
  // The whole valley is loaded again on its way there.
  await expect(a.getByTestId('invite-link')).toHaveValue(/#v=[0-9a-f]{32}&s=1&k=[0-9a-f]{32}$/, {
    timeout: 180_000,
  });
  await waitLive(a);
  const link = await a.getByTestId('invite-link').inputValue();
  // (A thing on the card that is done is a button that says so too.)
  await a.getByTestId('invite').getByRole('button', { name: 'Done', exact: true }).click();

  const b = await (await browser.newContext(size)).newPage();
  const invite = new URL(link);
  invite.search = QUERY;
  await b.goto(invite.toString());
  await b.getByTestId('join').click();
  await waitLive(b);
  await a.getByTestId('speed-1').click();

  // One of them takes a rope, by the tag on it, and the other is told there is another end.
  await a.getByTestId('duet-pin-frame').click();
  await a.getByTestId('duet-take').click();
  await expect(b.getByTestId('duet-invite')).toBeVisible({ timeout: 60_000 });
  await expect(a.getByTestId('duet-waiting')).toBeVisible({ timeout: 60_000 });
  await b.getByTestId('duet-join').click();

  for (const p of [a, b])
    await expect(p.getByTestId('duet-stage')).toHaveAttribute('data-act', 'frame', { timeout: 60_000 });
  expect((await duets(a))?.now?.hands).toEqual([0, 1]);
  await haul(a);
  await haul(b);

  // Up it goes, and there is a plate with both names on it, on both their screens.
  for (const p of [a, b]) await expect(p.getByTestId('duet-plate')).toBeVisible({ timeout: 300_000 });
  await a.screenshot({ path: `${SHOTS_DIR}/raise-the-frame.png` });
  const [mine, theirs] = [await duets(a), await duets(b)];
  expect(mine?.done).toHaveLength(1);
  expect(mine?.done[0]).toMatchObject({ act: 'frame', seats: [0, 1] });
  expect(theirs?.done).toEqual(mine?.done);
  expect(mine?.done[0]?.plaque).toBeGreaterThan(0);

  // It gives each of them their own valley back, and is not there to be done twice.
  for (const p of [a, b]) {
    await p.keyboard.press('Escape');
    await expect(p.getByTestId('duet-plate')).toHaveCount(0, { timeout: 60_000 });
    await expect(p.getByTestId('duet-pin-frame')).toHaveCount(0, { timeout: 60_000 });
  }
  const at = await hashesAt(a, b, await a.evaluate(() => window.__qoti.lastTurn()));
  expect(at.b).toBe(at.a);
});
