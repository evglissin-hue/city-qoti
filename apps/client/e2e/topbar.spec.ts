import { expect, test } from '@playwright/test';
import { openFeed, SHOTS_DIR, waitLive } from './helpers';

// The top bar reads at laptop widths. For every element inside the bar: its text does not
// overflow its own box (the Charter's name may ellipsize, by design), it stays inside the bar and
// inside its own pill or chip. The goal is on the card on the table and in the rank's hover; the bar
// has a sign for it only when the Charter is ready to sign, and then its words are whole. The card's
// corner stands clear of the bar, of the toolbar and of the map.
const SHOTS = SHOTS_DIR;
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
    await expect(page.getByTestId('rank')).toBeVisible();
    await expect(page.getByTestId('goal-pill')).toHaveCount(0);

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

      // One row. Every part of the bar sits on one line (their vertical centers agree), the bar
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

      // The goal is in the rank's hover, whole, with every goal under it.
      await expect(page.getByTestId('rank')).toHaveAttribute('title', /Charter: .+\n[✓○] /);

      // Nothing else on screen sits under the bar: the left column, the right side, a book, the map and
      // the card on the table all start below it, whichever lens made it taller; and the card's back,
      // the tallest thing in its corner, keeps clear of the toolbar and the map as well.
      const covered = () =>
        page.evaluate((): string[] => {
          const box = (el: Element) => el.getBoundingClientRect();
          const name = (el: Element) => `${el.tagName.toLowerCase()}.${[...el.classList].join('.')}`;
          const meet = (a: DOMRect, b: DOMRect) =>
            a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
          const drawn = (q: string) =>
            [...document.querySelectorAll(q)].filter((el) => box(el).width > 0 && box(el).height > 0);
          const hits: string[] = [];
          for (const [q, others] of [
            ['.topbar', '.side.left > *, .side.right > *, .book-slot, .minimap, .table-corner'],
            ['.table-corner', '.toolbar-row, .minimap, .view-corner'],
          ] as const)
            for (const a of drawn(q))
              for (const b of drawn(others)) if (meet(box(a), box(b))) hits.push(`${name(b)} on ${name(a)}`);
          return hits;
        });
      await expect(page.getByTestId('table-card')).toBeVisible();
      // The corner takes the toolbar's new width at the next frame, which on a slow host is a while.
      await expect.poll(covered, { message: `${width}px ${lens}: face up` }).toEqual([]);
      await openFeed(page);
      if (await page.getByTestId('feed-more').isVisible()) await page.getByTestId('feed-more').click();
      await page.waitForTimeout(400);
      await expect.poll(covered, { message: `${width}px ${lens}: back up` }).toEqual([]);
      await page.getByTestId('feed-fold').click();
      await expect(page.getByTestId('alerts')).toHaveCount(0);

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
          // The icon is there at every width; the word beside it from 1800.
          await expect(chip.locator('.good-icon')).toBeVisible();
          if (await shows('store-words')) await expect(chip.locator('.chip-label')).toBeVisible();
          else await expect(chip.locator('.chip-label')).toBeHidden();
          expect(await chip.getAttribute('title'), `${id} names itself on hover`).toMatch(
            new RegExp(`^${name}[^\\n]*\\n(.*\\n)?Opens Balances\\.$`),
          );
        }
        if (await shows('cover-days'))
          await expect(page.getByTestId('balance-food').locator('.cover-days')).toHaveText(/^\d+\+? days?$/);
        const words = await shows('demand-words');
        for (const kind of ['homes', 'shops', 'workshops', 'farmland']) {
          const bar = page.getByTestId(`demand-${kind}`);
          await expect(bar.locator('.demand-glyph')).toBeVisible();
          if (words) await expect(bar.locator('.demand-word')).toBeVisible();
          else await expect(bar.locator('.demand-word')).toBeHidden();
        }
        const rows = await page.evaluate(() => {
          const rect = (q: string) => document.querySelector(q)?.getBoundingClientRect();
          return {
            bar: rect('.topbar'),
            strip: rect('[data-testid="ledger-strip"]'),
            rank: rect('[data-testid="rank"]'),
          };
        });
        // The strip sits on the rank's row, right of it, inside the bar.
        expect(rows.strip && rows.rank && rows.strip.left >= rows.rank.right - 1).toBe(true);
        expect(
          rows.bar && rows.strip && rows.strip.left >= rows.bar.left && rows.strip.right <= rows.bar.right,
        ).toBe(true);
      } else {
        await expect(page.getByTestId('folk-chip')).toBeHidden();
        // The Hearth steers by Folk, Mood, Wishes and Patterns from day one.
        for (const id of ['hearth-folk', 'hearth-mood', 'hearth-wishes', 'hearth-patterns']) {
          await expect(page.getByTestId(id)).toBeVisible();
          expect(await page.getByTestId(id).getAttribute('title'), `${id} says what it opens`).toMatch(
            /Opens /,
          );
        }
        await expect(page.getByTestId('hearth-patterns-amount')).toHaveText(/^\d+$/);
        if (await page.getByTestId('renown').count()) {
          expect(await page.getByTestId('renown').evaluate((el) => el.tagName)).toBe('BUTTON');
        }
      }

      // Larger type (figures 1.05rem, labels 0.8rem, the date line 0.85rem) and no dead gap
      // wider than a chip: the strip's chips share the middle between them.
      const type = await page.evaluate(() => {
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
        const small: string[] = [];
        const check = (sel: string, min: number) => {
          for (const el of document.querySelectorAll(`.topbar ${sel}`)) {
            const r = el.getBoundingClientRect();
            if (r.width === 0 || getComputedStyle(el).display === 'none') continue;
            const px = parseFloat(getComputedStyle(el).fontSize);
            if (px < min * rem - 0.5) small.push(`${sel} ${px}px < ${min}rem`);
          }
        };
        check('.chip-amount', 1.05);
        check('.chip-label, .chip-second, .demand-label, .demand-word, .goal-head', 0.8);
        check('.date-chip, .dial-line', 0.85);
        const mid = document.querySelector('.topbar-middle')!.getBoundingClientRect();
        const chips = [
          ...document.querySelectorAll(
            '.topbar-middle .lens-strip > *:not(.balance-chips):not(.strip-end), .topbar-middle .balance-chips > *, .topbar-middle .strip-end > *',
          ),
        ]
          .map((el) => el.getBoundingClientRect())
          .filter((r) => r.width > 0)
          .sort((a, b) => a.left - b.left);
        const widest = Math.max(...chips.map((r) => r.width));
        let gap = chips[0]!.left - mid.left;
        for (let i = 1; i < chips.length; i++) gap = Math.max(gap, chips[i]!.left - chips[i - 1]!.right);
        gap = Math.max(gap, mid.right - chips[chips.length - 1]!.right);
        return { small, gap, widest };
      });
      expect(type.small, `${width}px ${lens}: type too small`).toEqual([]);
      expect(
        type.gap,
        `${width}px ${lens}: a dead gap of ${Math.round(type.gap)}px is wider than a chip (${Math.round(type.widest)}px)`,
      ).toBeLessThanOrEqual(type.widest);

      const box = await page.locator('.topbar').boundingBox();
      if (!box) throw new Error('no top bar');
      await page.screenshot({
        path: `${SHOTS}/topbar-${width}-${lens}.png`,
        animations: 'disabled',
        clip: {
          x: 0,
          y: Math.max(0, box.y - 6),
          width,
          height: Math.min(height, box.height + 16),
        },
      });
      if (lens === 'ledger' && width === 1250) {
        await page.screenshot({ path: `${SHOTS}/topbar-full-1250.png`, animations: 'disabled' });
      }
    }
  });
}
