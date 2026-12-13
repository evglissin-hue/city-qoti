// C5H, P8A: where Show me points, when it is done, each seat's list, the notes, the clock's wait for
// the welcome, and where the off-screen chip may sit.
import { content } from '@qoti/content';
import {
  createWorld,
  defaultSettings,
  guideView,
  TICKS_PER_HOUR,
  type GuideTaskView,
  type GuideView,
} from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import {
  edgeChip,
  founderName,
  guideCopy,
  guideList,
  guideShown,
  holdsClock,
  letterParts,
  listCount,
  notePages,
  noteText,
  placeName,
  pointDone,
  pointTargets,
  soloGuide,
  soloLetter,
  withPartner,
  type GuideUiNow,
  type Rect,
} from './guide';
import { lenses, overlays } from './lenses';
import { panels } from './panels';

const step = (point: GuideView['point'], lens: GuideView['lens'] = 'ledger'): GuideView => ({
  step: 0,
  of: 8,
  id: 'x',
  lens,
  letter: '',
  hint: '',
  ...(point && { point }),
  done: [],
  hidden: [false, false, false, false],
  over: false,
});

/** The content's tasks as the sim lists them: `done` by id, the together task skipped when solo. */
function view(done: string[] = [], solo = false): GuideView {
  const tasks: GuideTaskView[] = content.guide.steps.map((s) => ({
    id: s.id,
    lens: s.lens,
    title: s.title ?? s.id,
    hint: s.hint,
    done: done.includes(s.id),
    ...(solo && s.lens === 'both' && { skipped: true }),
  }));
  return { ...step(undefined), tasks, done: tasks.map((t) => t.done) };
}

const ui = (o: Partial<GuideUiNow> = {}): GuideUiNow => ({
  lens: 'ledger',
  panel: null,
  overlay: null,
  tool: 'inspect',
  overlayListOpen: false,
  ...o,
});

describe('Show me', () => {
  it('points at the tool, or at the lens it lives in, until it is in hand', () => {
    const g = step({ tool: 'lane' });
    expect(pointTargets(g, ui())).toEqual(['tool-lane', 'tool-group-roads', 'lens-ledger']);
    expect(pointTargets(g, ui({ tool: 'lane' }))).toEqual([]);
    expect(pointDone(g, ui({ tool: 'lane' }))).toBe(true);
  });

  it('points at a book until it is open', () => {
    const g = step({ panel: 'wishes' }, 'hearth');
    expect(pointTargets(g, ui({ lens: 'ledger' }))).toEqual(['book-wishes', 'lens-hearth']);
    // P3B: in its own lens the Books button points the way while the shelf is shut.
    expect(pointTargets(g, ui({ lens: 'hearth' }))).toEqual(['book-wishes', 'books']);
    expect(pointTargets(g, ui({ lens: 'hearth', panel: 'wishes' }))).toEqual([]);
  });

  it('points at the overlay menu, then the overlay, in its lens', () => {
    const g = step({ overlay: 'charm' }, 'hearth');
    expect(pointTargets(g, ui({ lens: 'ledger' }))).toEqual(['lens-hearth']);
    expect(pointTargets(g, ui({ lens: 'hearth' }))).toEqual(['overlays']);
    expect(pointTargets(g, ui({ lens: 'hearth', overlayListOpen: true }))).toEqual([
      'overlay-charm',
      'overlays',
    ]);
    expect(pointTargets(g, ui({ lens: 'hearth', overlay: 'charm' }))).toEqual([]);
  });

  it("a 'both' task points through the seat's own lens", () => {
    expect(pointTargets(step({ tool: 'building' }, 'both'), ui({ lens: 'hearth' }))).toEqual([
      'tool-building',
      'lens-hearth',
    ]);
  });

  it('a Hearth task asked for from the Ledger ends at the Hearth switch', () => {
    for (const s of content.guide.steps.filter((x) => x.lens === 'hearth' && x.point?.tool)) {
      const targets = pointTargets({ lens: s.lens, point: { tool: s.point!.tool! } }, ui({ lens: 'ledger' }));
      expect(targets.at(-1), s.id).toBe('lens-hearth');
    }
  });

  it("names only tools, books and overlays the client has (the content's points)", () => {
    // R1D: the zone brush for the homes, Workshops and the first workshop.
    // P8: and the Hearth's own tasks: a footpath, flowers, a seat from Decor, a pond.
    const tools = ['building', 'decor', 'flowers', 'lane', 'path', 'plan', 'pond', 'zone'];
    for (const s of content.guide.steps) {
      const p = s.point;
      if (!p) continue;
      if (p.tool) expect(tools, s.id).toContain(p.tool);
      if (p.panel)
        expect(
          panels.map((x) => x.id),
          s.id,
        ).toContain(p.panel);
      if (p.overlay)
        expect(
          overlays.map((x) => x.id),
          s.id,
        ).toContain(p.overlay);
    }
    expect(lenses.map((l) => l.id)).toEqual(['hearth', 'ledger']);
  });

  it('names every place a task points at on the map', () => {
    for (const s of content.guide.steps.filter((x) => x.point?.tile))
      expect(placeName(s.id), s.id).not.toBe('Over here');
    expect(placeName('lane-to-gate')).toBe('The valley gate');
  });
});

describe('the lists', () => {
  it('each seat has five of its own at minute one, and the together task last on both', () => {
    const g = view();
    for (const lens of ['hearth', 'ledger'] as const) {
      const list = guideList(g, lens);
      expect(list.filter((t) => t.lens === lens)).toHaveLength(5);
      expect(list.at(-1)!.id).toBe('together');
      expect(listCount(list)).toEqual({ done: 0, of: 6 });
    }
    expect(guideList(g, 'hearth')[0]!.id).toBe('first-path');
  });

  it('a lone seat sees five on each list, and is told so', () => {
    const g = view(['first-path'], true);
    expect(soloGuide(g)).toBe(true);
    expect(soloGuide(view())).toBe(false);
    expect(listCount(guideList(g, 'hearth'))).toEqual({ done: 1, of: 5 });
    expect(guideCopy.partner('ledger', 1, 5, true)).toBe('Your Ledger list: 1 of 5');
    expect(guideCopy.partner('ledger', 1, 5, false)).toBe("The Ledger's list: 1 of 5");
  });

  it('puts the together task back the moment a partner joins, before the next view', () => {
    const g = view(['first-path'], true);
    expect(withPartner(g, 1)).toBe(g);
    const two = withPartner(g, 2);
    expect(soloGuide(two)).toBe(false);
    expect(listCount(guideList(two, 'ledger'))).toEqual({ done: 0, of: 6 });
    expect(withPartner({ ...g, over: true }, 2).tasks).toBe(g.tasks);
  });

  it("the sim's own view of a new valley lists every task, open", () => {
    const w = createWorld('guide-lists', defaultSettings());
    const g = guideView(w);
    expect(g.tasks?.map((t) => t.id)).toEqual(content.guide.steps.map((s) => s.id));
    expect(guideList(g, 'hearth').every((t) => !t.done && t.title.length > 0)).toBe(true);
  });

  it('every task has a title, a note and a hint, and the notes page from the welcome', () => {
    const g = view();
    const pages = notePages(guideList(g, 'ledger'));
    expect(pages[0]).toBe('welcome');
    expect(pages).toHaveLength(7);
    for (const id of pages) {
      const n = noteText(id, g);
      expect(n.letter.length, id).toBeGreaterThan(40);
      if (id !== 'welcome') expect(n.hint.length, id).toBeGreaterThan(0);
      if (id !== 'welcome') expect(n.title, id).toBeTruthy();
      // House style: no em dashes in anything the guide shows.
      expect(n.letter + n.hint, id).not.toMatch(/—/);
    }
  });

  it('a tick names the tasks warmly', () => {
    expect(guideCopy.ticked(['Lay a footpath'])).toBe('Tobias ticks off: Lay a footpath.');
    expect(guideCopy.ticked(['A', 'B', 'C'])).toBe('Tobias ticks off: A, B and C.');
  });
});

describe('the clock waits for the welcome', () => {
  const o = { seat: 0, welcomeRead: false, tick: 40, speed: 1, ticksPerHour: TICKS_PER_HOUR };
  it('for the founder, unread, in the first hour, at speed 1 only', () => {
    expect(holdsClock(o)).toBe(true);
    expect(holdsClock({ ...o, seat: 1 })).toBe(false);
    expect(holdsClock({ ...o, welcomeRead: true })).toBe(false);
    expect(holdsClock({ ...o, tick: TICKS_PER_HOUR })).toBe(false);
    expect(holdsClock({ ...o, speed: 3 })).toBe(false);
    expect(holdsClock({ ...o, speed: 0 })).toBe(false);
  });
});

describe('the off-screen chip', () => {
  // 1440 by 900, the top bar down to 60: the toolbar, the minimap and its corner, the card, the feed.
  const frame: Rect = { x: 8, y: 68, w: 1424, h: 824 };
  const blocked: Rect[] = [
    { x: 392, y: 825, w: 657, h: 63 },
    { x: 1282, y: 682, w: 148, h: 148 },
    { x: 1273, y: 840, w: 157, h: 48 },
    { x: 12, y: 560, w: 300, h: 224 },
    { x: 10, y: 70, w: 270, h: 82 },
  ];
  const size = { w: 170, h: 34 };
  const clear = (c: { x: number; y: number }) =>
    blocked.every(
      (b) =>
        c.x + size.w / 2 <= b.x ||
        c.x - size.w / 2 >= b.x + b.w ||
        c.y + size.h / 2 <= b.y ||
        c.y - size.h / 2 >= b.y + b.h,
    );

  it('never sits on the corner buttons, the minimap, the toolbar, the card or the feed', () => {
    // Targets all round the screen, far off.
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * 2 * Math.PI;
      const t = { x: 720 + Math.cos(a) * 3000, y: 480 + Math.sin(a) * 3000 };
      const c = edgeChip(t, size, frame, blocked);
      expect(clear(c), `angle ${i * 5}`).toBe(true);
      expect(c.x - size.w / 2).toBeGreaterThanOrEqual(frame.x - 0.01);
      expect(c.x + size.w / 2).toBeLessThanOrEqual(frame.x + frame.w + 0.01);
      expect(c.y - size.h / 2).toBeGreaterThanOrEqual(frame.y - 0.01);
      expect(c.y + size.h / 2).toBeLessThanOrEqual(frame.y + frame.h + 0.01);
    }
  });

  it('sits on the edge nearest the true direction, and its caret points the way', () => {
    const right = edgeChip({ x: 4000, y: 400 }, size, frame, blocked);
    expect(right.x).toBeCloseTo(frame.x + frame.w - size.w / 2);
    expect(Math.abs(right.angle)).toBeLessThan(0.2);
    // Down and to the right, toward the corner buttons: in the gap between them and the toolbar.
    const corner = edgeChip({ x: 3000, y: 2400 }, size, frame, blocked);
    expect(clear(corner)).toBe(true);
    expect(corner.x).toBeGreaterThan(1049);
    // Further round, past the minimap: on the right edge above it.
    const side = edgeChip({ x: 4000, y: 1500 }, size, frame, blocked);
    expect(clear(side)).toBe(true);
    expect(side.y).toBeLessThan(682);
    expect(corner.angle).toBeGreaterThan(0);
    expect(corner.angle).toBeLessThan(Math.PI / 2);
    const up = edgeChip({ x: 700, y: -3000 }, size, frame, blocked);
    expect(up.y).toBeCloseTo(frame.y + size.h / 2);
  });
});

describe('who sees the guide', () => {
  it('each seat for itself, while it runs, and for the farewell', () => {
    const g = step(undefined);
    g.hidden[1] = true;
    expect(guideShown(g, 0)).toBe(true);
    expect(guideShown(g, 1)).toBe(false);
    expect(guideShown({ ...g, over: true }, 0)).toBe(false);
    expect(guideShown({ ...g, over: true, id: 'farewell' }, 0)).toBe(true);
    expect(guideShown(null, 0)).toBe(false);
  });

  it('reads a letter as salutation, body and signature', () => {
    const parts = letterParts(content.guide.steps[0]!.letter);
    expect(parts.salutation).toBe('Dear both,');
    expect(parts.signature).toMatch(/Tobias Merriweather/);
    expect(parts.body.length).toBeGreaterThanOrEqual(2);
    const welcome = letterParts(content.guide.welcome ?? '');
    expect(welcome.signature).toMatch(/County Surveyor/);
  });
});

describe('the letters in a solo valley', () => {
  // Every page a lone founder can open: the welcome, each task still on the lists, both farewells.
  const g = step(undefined);
  const pages: [string, GuideView][] = [
    ['welcome', g],
    ...content.guide.steps.filter((s) => s.lens !== 'both').map((s): [string, GuideView] => [s.id, g]),
    ['farewell', { ...g, id: 'farewell', letter: content.guide.farewell ?? '' }],
    ['farewell', { ...g, id: 'farewell', letter: content.guide.farewellAfterPippa ?? '' }],
  ];
  // Words that only make sense written to a pair.
  const PAIR = /\b(dear both|both of you|each of you|two of you|one of you|each other|partner(ship)?)\b/i;

  it('are written to one founder, on every page', () => {
    expect(pages.length).toBeGreaterThan(10);
    for (const [id, view] of pages) {
      const { letter } = noteText(id, view, true);
      expect(letter, id).not.toMatch(PAIR);
      const parts = letterParts(letter.split('{seat}').join('Kat'));
      expect(parts.salutation, id).toBe('Dear Kat,');
      expect(parts.signature, id).toMatch(/Tobias Merriweather/);
      expect(parts.body.length, id).toBeGreaterThanOrEqual(2);
    }
  });

  it('say the one founder keeps both lists, and change nothing else', () => {
    const solo = noteText('welcome', g, true).letter;
    expect(solo).toContain('two short lists');
    expect(solo).toContain('{town}');
    for (const [id, view] of pages.slice(1)) {
      const pair = noteText(id, view).letter.split('\n');
      const one = noteText(id, view, true).letter.split('\n');
      expect(one.slice(1), id).toEqual(pair.slice(1));
    }
  });

  it('leave a valley for two as written', () => {
    expect(letterParts(noteText('welcome', g).letter).salutation).toBe('Dear both,');
    expect(noteText('welcome', g).letter).toBe(content.guide.welcome);
    expect(noteText('timber', g).letter).toBe(content.guide.steps.find((s) => s.id === 'timber')!.letter);
  });

  it('leave a letter with no salutation alone', () => {
    expect(soloLetter('timber', 'No greeting.\nTobias')).toBe('No greeting.\nTobias');
  });

  it('name the founder, and never an unnamed seat', () => {
    expect(founderName('Kat')).toBe('Kat');
    expect(founderName('  Kat ')).toBe('Kat');
    expect(founderName('Player 1')).toBe('founder');
    expect(founderName('')).toBe('founder');
    expect(founderName(undefined)).toBe('founder');
    // The welcome opens a turn before the seat takes its name: the name typed on this device stands in.
    expect(founderName('Player 1', 'Kat')).toBe('Kat');
    expect(founderName(undefined, 'Kat')).toBe('Kat');
    expect(founderName('Odile', 'Kat')).toBe('Odile');
    expect(founderName('Player 1', '')).toBe('founder');
  });

  it('tell Settings nothing about a partner', () => {
    expect(guideCopy.settingsHintSolo).not.toMatch(/partner/i);
    expect(guideCopy.settingsHint).toMatch(/partner/i);
  });
});
