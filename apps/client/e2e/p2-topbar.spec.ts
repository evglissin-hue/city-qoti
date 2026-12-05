import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { waitLive } from './helpers';

// P2-B: the top bar reads at laptop widths. For every element inside the bar: its text does not
// overflow its own box (the Charter's name may ellipsize, by design), it stays inside the bar and
// inside its own pill or chip, and the goal's words are whole.
const SHOTS = fileURLToPath(new URL('../../../docs/build/screenshots', import.meta.url));
const QUERY = '?debug&quality=low&fixture=hamlet';
const SIZES = [
  { width: 1250, height: 680 },
  { width: 1366, height: 768 },
  { width: 1440, height: 900 },
  { width: 1728, height: 1000 },
  { width: 2000, height: 1100 },
] as const;

interface Problem {
  what: string;
  why: string;
}

for (const { width, height } of SIZES) {
  test(`the top bar fits and reads at ${width}x${height}, in both lenses`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width, height });
    await page.goto(`/${QUERY}`);
    await waitLive(page);
    await expect(page.getByTestId('goal-pill')).toBeVisible();

    for (const lens of ['ledger', 'hearth'] as const) {
      await page.getByTestId(`lens-${lens}`).click();
      await expect(page.getByTestId(`${lens}-strip`)).toBeVisible();
      await page.waitForTimeout(400);

      const problems = await page.evaluate((): Problem[] => {
        const out: Problem[] = [];
        const bar = document.querySelector('.topbar');
        if (!bar) return [{ what: '.topbar', why: 'missing' }];
        const barBox = bar.getBoundingClientRect();
        const name = (el: Element) => `${el.tagName.toLowerCase()}.${[...el.classList].join('.')}`;
        const inside = (inner: DOMRect, outer: DOMRect) =>
          inner.left >= outer.left - 1 &&
          inner.right <= outer.right + 1 &&
          inner.top >= outer.top - 1 &&
          inner.bottom <= outer.bottom + 1;
        for (const el of bar.querySelectorAll('*')) {
          const box = el.getBoundingClientRect();
          if (box.width === 0 || box.height === 0) continue; // not drawn (hidden by a query)
          if (getComputedStyle(el).display === 'none') continue;
          const label = name(el);
          // The Charter's name is the one thing allowed to ellipsize.
          const ellipsizes = el.classList.contains('goal-name');
          if (!ellipsizes && el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0) {
            // Inline boxes report 0 for clientWidth; real overflow is on block and flex boxes.
            out.push({ what: label, why: `text overflows its box (${el.scrollWidth} > ${el.clientWidth})` });
          }
          if (!inside(box, barBox)) out.push({ what: label, why: 'sticks out of the top bar' });
          const holder = el.closest(
            '.goal-pill, .balance-chip, .folk-chip, .demand-bar, .winter-reserve, .strip-chip, .sky-dial-button',
          );
          if (holder && holder !== el && !inside(box, holder.getBoundingClientRect())) {
            out.push({ what: label, why: `sticks out of its ${name(holder)}` });
          }
        }
        return out;
      });
      expect(problems, `${width}px ${lens}: ${JSON.stringify(problems)}`).toEqual([]);

      // P5A: one row. Every part of the bar sits on one line (their vertical centers agree), the bar
      // stays slim, and the parts keep their order without touching: town, stats, the lens strip,
      // the dial, the speed and the menu.
      const row = await page.evaluate(() => {
        const bar = document.querySelector('.topbar')!.getBoundingClientRect();
        const parts = [...document.querySelectorAll('.topbar > *')]
          .map((el) => ({ name: el.className, r: el.getBoundingClientRect() }))
          .filter((p) => p.r.width > 0 && p.r.height > 0);
        const strip = document.querySelector('.topbar-middle > *');
        const mid = document.querySelector('.topbar-middle');
        return {
          height: bar.height,
          barMid: bar.top + bar.height / 2,
          parts: parts.map((p) => ({
            name: p.name,
            left: p.r.left,
            right: p.r.right,
            mid: p.r.top + p.r.height / 2,
          })),
          stripOver: strip && mid ? strip.scrollWidth - mid.clientWidth : 0,
          sun: !!document.querySelector('.dial-sun, .dial-moon'),
        };
      });
      expect(row.height, `${width}px ${lens}: the bar is one slim row`).toBeLessThanOrEqual(60);
      for (const p of row.parts)
        expect(Math.abs(p.mid - row.barMid), `${width}px ${lens}: ${p.name} is off the row`).toBeLessThan(6);
      for (let i = 1; i < row.parts.length; i++)
        expect(
          row.parts[i]!.left,
          `${width}px ${lens}: ${row.parts[i]!.name} overlaps ${row.parts[i - 1]!.name}`,
        ).toBeGreaterThanOrEqual(row.parts[i - 1]!.right - 1);
      expect(
        row.stripOver,
        `${width}px ${lens}: the lens strip needs more room than it has`,
      ).toBeLessThanOrEqual(0);
      expect(row.sun, 'the dial shows the sun or the moon').toBe(true);
      await expect(page.getByTestId('weather')).toBeVisible();

      // The goal's words are whole: no ellipsis, nothing clipped.
      const words = page.locator('[data-testid="goal-pill"] .goal-words');
      const goalShown = await page.locator('.topbar.show-goal-words').count();
      if (goalShown) await expect(words).toBeVisible();
      else await expect(words).toBeHidden();
      if (goalShown) {
        const fit = await words.evaluate((el) => ({
          text: el.textContent ?? '',
          clipped: el.scrollWidth > el.clientWidth + 1,
          cut: getComputedStyle(el).textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth,
        }));
        expect(fit.text.length).toBeGreaterThan(0);
        expect(fit.clipped || fit.cut, `the goal "${fit.text}" is cut at ${width}px`).toBe(false);
      }

      // Nothing else on screen sits under the bar: the left feed, the right side, a book and the
      // minimap all start below it, whichever lens made it taller.
      const covered = await page.evaluate((): string[] => {
        const bar = document.querySelector('.topbar')?.getBoundingClientRect();
        if (!bar) return ['no top bar'];
        const hits: string[] = [];
        const others = document.querySelectorAll('.side.left > *, .side.right > *, .book-slot, .minimap');
        for (const el of others) {
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;
          const overlaps =
            r.left < bar.right && r.right > bar.left && r.top < bar.bottom && r.bottom > bar.top;
          if (overlaps) hits.push(`${el.tagName.toLowerCase()}.${[...el.classList].join('.')}`);
        }
        return hits;
      });
      expect(covered, `${width}px ${lens}: the top bar overlaps ${covered.join(', ')}`).toEqual([]);

      if (lens === 'ledger') {
        // Amounts first: every chip shows its name and a figure, Folk leads, and the strip shares the
        // bar's one row with the demand bars (their words, or their letters where room is short).
        const shows = async (rung: string) => (await page.locator(`.topbar.show-${rung}`).count()) > 0;
        await expect(page.getByTestId('folk-chip')).toBeVisible();
        await expect(page.getByTestId('folk-amount')).toHaveText(/^\d/);
        for (const [id, name] of [
          ['balance-food', 'Food'],
          ['balance-fuel', 'Fuel'],
          ['material-timber', 'Timber'],
          ['material-stone', 'Stone'],
          ['balance-wares', 'Wares'],
          ['balance-treats', 'Treats'],
        ] as const) {
          const chip = page.getByTestId(id);
          await expect(chip).toBeVisible();
          await expect(chip.locator('.chip-label')).toHaveText(name);
          await expect(chip.locator('.chip-amount')).toHaveText(/^\d[\d.]*k?( of \d[\d.]*k?)?$/);
          if (await shows('good-icons')) await expect(chip.locator('.good-icon')).toBeVisible();
        }
        if (await shows('cover-days'))
          await expect(page.getByTestId('balance-food').locator('.cover-days')).toHaveText(/^\d+\+? days?$/);
        const words = await shows('demand-words');
        for (const kind of ['homes', 'shops', 'workshops', 'farmland']) {
          await expect(
            page.getByTestId(`demand-${kind}`).locator(words ? '.demand-word' : '.demand-letter'),
          ).toBeVisible();
        }
        const rows = await page.evaluate(() => {
          const rect = (q: string) => document.querySelector(q)?.getBoundingClientRect();
          return {
            bar: rect('.topbar'),
            strip: rect('[data-testid="ledger-strip"]'),
            goal: rect('[data-testid="goal-pill"]'),
          };
        });
        // The strip sits on the goal pill's row, right of it, inside the bar.
        expect(rows.strip && rows.goal && rows.strip.left >= rows.goal.right - 1).toBe(true);
        expect(
          rows.bar && rows.strip && rows.strip.left >= rows.bar.left && rows.strip.right <= rows.bar.right,
        ).toBe(true);
      } else {
        await expect(page.getByTestId('folk-chip')).toBeHidden();
      }

      const box = await page.locator('.topbar').boundingBox();
      if (!box) throw new Error('no top bar');
      await page.screenshot({
        path: `${SHOTS}/p2-topbar-${width}-${lens}.png`,
        animations: 'disabled',
        clip: {
          x: 0,
          y: Math.max(0, box.y - 6),
          width,
          height: Math.min(height, box.height + 16),
        },
      });
      if (lens === 'ledger' && width === 1250) {
        await page.screenshot({ path: `${SHOTS}/p2-topbar-full-1250.png`, animations: 'disabled' });
      }
    }
  });
}
