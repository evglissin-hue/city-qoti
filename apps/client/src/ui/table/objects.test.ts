// @vitest-environment happy-dom
// The things beside the card, with fakes for the features to come: how many lie there, what is new
// about them, and that they can be picked up without a mouse.
import { signal } from '@preact/signals';
import { TICKS_PER_DAY } from '@qoti/sim';
import { h } from 'preact';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Session } from '../../app/session';
import { signedLetter } from '../letters';
import { mockSession } from '../mocks/session';
import { mockCard } from '../mocks/table';
import { panels } from '../panels';
import { mount, settle, type Mounted } from '../test/dom';
import { isNews, markPickedUp, MOST_OBJECTS, objectsShown, tableObjects, type TableObject } from './objects';
import { postWaiting } from './post';
import { TableCard } from './TableCard';
import { TableThings } from './Things';

let view: Mounted | null = null;
beforeEach(() => localStorage.clear());
afterEach(() => {
  view?.unmount();
  view = null;
});

const picked: string[] = [];
beforeEach(() => void (picked.length = 0));

const fake = (id: string, over: Partial<TableObject> = {}): TableObject => ({
  id,
  title: () => `The ${id}`,
  shown: () => true,
  open: () => void picked.push(id),
  Picture: () => h('svg', { viewBox: '0 0 44 44' }),
  ...over,
});

const row = async (session: Session, objects: readonly TableObject[]) =>
  (view = await mount(h(TableThings, { session, objects })));

describe('the registry', () => {
  it('keeps one line per object, alphabetical, and none of them is a book', () => {
    const ids = tableObjects.map((o) => o.id);
    expect(ids).toEqual([...ids].sort());
    expect(new Set(ids).size).toBe(ids.length);
    const books = new Set(panels.filter((p) => p.side === 'book').map((p) => p.id));
    for (const id of ids) expect(books.has(id), id).toBe(false);
  });
});

describe('the row', () => {
  it('takes no room when nothing lies there', async () => {
    const { session } = mockSession();
    await row(session, [fake('rope', { shown: () => false })]);
    expect(view!.find('table-things')).toBeNull();
    expect(view!.root.innerHTML).toBe('');
  });

  it('holds four at the most, in the order of the registry', async () => {
    const { session } = mockSession();
    const five = ['fan', 'lantern', 'note', 'petition', 'rope'].map((id) => fake(id));
    expect(objectsShown(session, five)).toHaveLength(MOST_OBJECTS);
    await row(session, five);
    const ids = [...view!.root.querySelectorAll('[data-testid^="table-object-"]')].map((e) =>
      e.getAttribute('data-testid'),
    );
    expect(ids).toEqual(['fan', 'lantern', 'note', 'petition'].map((id) => `table-object-${id}`));
  });

  it('opens what it belongs to, by its name', async () => {
    const { session } = mockSession();
    await row(session, [fake('petition'), fake('rope')]);
    const rope = view!.get('table-object-rope');
    expect(rope.tagName).toBe('BUTTON');
    expect(rope.title).toBe('The rope');
    await view!.click(rope);
    expect(picked).toEqual(['rope']);
  });

  it('comes and goes with what it belongs to', async () => {
    const { session } = mockSession();
    const live = signal(false);
    await row(session, [fake('lantern', { shown: () => live.value })]);
    expect(view!.find('table-object-lantern')).toBeNull();
    live.value = true;
    await settle();
    expect(view!.find('table-object-lantern')).not.toBeNull();
  });
});

describe('the mark on something new', () => {
  it('goes when this seat picks it up, comes back with the next thing, and never counts', async () => {
    const { session } = mockSession();
    const clue = signal('one clue');
    const note = fake('note', { news: () => clue.value });
    await row(session, [note]);
    const at = () => view!.get('table-object-note');
    expect(at().getAttribute('data-news')).toBe('true');
    expect(at().getAttribute('aria-label')).toContain('(new)');
    expect(at().textContent).toBe('');
    await view!.click(at());
    expect(at().getAttribute('data-news')).toBe('false');
    clue.value = 'two clues';
    await settle();
    expect(at().getAttribute('data-news')).toBe('true');
  });

  it('is kept by valley and by seat', () => {
    const a = mockSession(undefined, 0).session;
    const b = mockSession(undefined, 1).session;
    const o = fake('fan');
    markPickedUp(a, o);
    expect(isNews(a, o)).toBe(false);
    expect(isNews(b, o)).toBe(true);
    (b.target as { valleyId: string }).valleyId = 'elsewhere';
    markPickedUp(b, o);
    expect(isNews(a, o)).toBe(false);
  });
});

describe('the post', () => {
  const words = 'So at six each morning I shall put one card on the table.\nWren Alder';

  it('holds what folk wrote and what was printed, and opens the letter first', async () => {
    const { session } = mockSession();
    session.ui.edition.value = { tally: {}, lines: [], places: [] } as never;
    session.ui.quiet.value = new Map([['edition', session.ui.edition.value]]);
    const letter = signedLetter(words, session.mirror.tick.value, session.mirror.residents.values())!;
    session.ui.postLetters.value = [letter];
    await row(session, tableObjects);
    const post = view!.get('table-object-post');
    expect(post.title.split('\n')).toEqual(['A letter from Wren Alder', 'The evening edition']);
    await view!.click(post);
    expect(session.ui.storyLetter.value).toBe(letter);
    // One thing at a time: the stack steps back while a letter is open, and holds one less after.
    expect(view!.find('table-object-post')).toBeNull();
    session.ui.storyLetter.value = null;
    await settle();
    expect(view!.get('table-object-post').title).toBe('The evening edition');
  });

  it('keeps a story letter for two days while its seal is whole', async () => {
    const { session } = mockSession();
    const now = session.mirror.tick.value;
    const story = { arc: 'some-arc', from: 'Pippa Lark', residentId: 0, text: 'Dear friend,', step: 1 };
    session.mirror.letters.value = [
      { ...story, tick: now - 3 * TICKS_PER_DAY, step: 0 },
      { ...story, tick: now - 100 },
    ];
    expect(postWaiting(session).map((w) => w.title)).toEqual(['A letter from Pippa Lark']);
    postWaiting(session)[0]!.open();
    expect(session.ui.storyLetter.value?.step).toBe(1);
    expect(postWaiting(session)).toEqual([]);
  });

  it('can be put away unread, all of it', async () => {
    const { session } = mockSession();
    session.ui.edition.value = { tally: {}, lines: [], places: [] } as never;
    session.ui.quiet.value = new Map([['edition', session.ui.edition.value]]);
    session.ui.postLetters.value = [
      signedLetter(words, session.mirror.tick.value, session.mirror.residents.values())!,
    ];
    session.mirror.letters.value = [
      {
        arc: 'some-arc',
        from: 'Pippa Lark',
        residentId: 0,
        text: 'Dear,',
        step: 1,
        tick: session.mirror.tick.value,
      },
    ];
    await row(session, tableObjects);
    expect(postWaiting(session)).toHaveLength(3);
    await view!.click(view!.get('post-file-all'));
    expect(postWaiting(session)).toEqual([]);
    expect(view!.find('table-things')).toBeNull();
  });
});

describe('beside the card', () => {
  it('lies over its upper edge, and is put by while a book is open', async () => {
    const { session } = mockSession();
    session.mirror.table.value = mockCard;
    session.mirror.letters.value = [];
    session.ui.edition.value = { tally: {}, lines: [], places: [] } as never;
    session.ui.quiet.value = new Map([['edition', session.ui.edition.value]]);
    view = await mount(h(TableCard, { session }));
    const corner = view.get('table-corner');
    expect(corner.firstElementChild).toBe(view.get('table-things'));
    expect(view.get('table-object-post').title).toBe('The evening edition');
    session.ui.panel.value = 'chronicle';
    await settle();
    expect(view.find('table-things')).toBeNull();
  });
});
