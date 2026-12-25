// @vitest-environment happy-dom
// The letter that comes with the first card: once a seat, whoever was there that morning, and as post.
import { cardLetter } from '@qoti/content';
import { beforeEach, describe, expect, it } from 'vitest';
import { signedLetter } from '../letters';
import { mockSession } from '../mocks/session';
import { mockCard } from '../mocks/table';
import { introduceCard } from './introduction';

beforeEach(() => localStorage.clear());

const letter = (name: string) => ({ kind: 'letter', text: cardLetter.pair.replace('{name}', name) });
const from = (s: ReturnType<typeof mockSession>['session']) => s.ui.postLetters.value.map((l) => l.from);

describe('a notice with a name under it', () => {
  it('is a letter from that resident, and a line of news is not', () => {
    const { session } = mockSession();
    const r = [...session.mirror.residents.values()][0]!;
    const name = `${r.given} ${r.family}`;
    const l = signedLetter(`Something new.\n${name}`, 40, session.mirror.residents.values());
    expect(l).toMatchObject({ from: name, residentId: r.id, tick: 40 });
    const all = session.mirror.residents.values();
    expect(signedLetter('Thornmouth offers a contract.', 40, all)).toBeNull();
    expect(signedLetter('One line.\nAnd another.', 40, all)).toBeNull();
  });
});

describe('the letter with the first card', () => {
  it('lies with the post when the sim sends it, and only once', () => {
    const { session } = mockSession();
    session.mirror.table.value = mockCard;
    const news = { kind: 'letter', text: 'Bramblewick sends its regards.' };
    expect(introduceCard(session, [letter('Wren Alder'), news])).toEqual([news]);
    expect(from(session)).toEqual(['Wren Alder']);
    expect(introduceCard(session, [])).toEqual([]);
    expect(from(session)).toEqual(['Wren Alder']);
  });

  it('comes from the Town Hall to a seat that was away that morning', () => {
    const { session } = mockSession(undefined, 1);
    (session.target as { mode: string }).mode = 'online';
    session.mirror.table.value = null;
    introduceCard(session, []);
    expect(from(session)).toEqual([]);
    session.mirror.table.value = mockCard;
    introduceCard(session, []);
    introduceCard(session, []);
    expect(from(session)).toEqual([cardLetter.nobody]);
    expect(session.ui.postLetters.value[0]!.text).toContain('the two of you');
  });

  it('never mentions a partner to somebody who builds alone', () => {
    const { session } = mockSession();
    (session.target as { mode: string }).mode = 'solo';
    session.mirror.table.value = mockCard;
    introduceCard(session, []);
    expect(session.ui.postLetters.value[0]!.text).not.toMatch(/two of you|both/);
  });
});
