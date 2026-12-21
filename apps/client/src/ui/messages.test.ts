// A refusal is worded for what was refused: a district or a contract turned away has its own line
// where the general one would point at the wrong book.
import { describe, expect, it } from 'vitest';
import { REJECT_TEXT, rejectText, rejectTextFor, undoText } from './messages';

describe('refusals by the command refused', () => {
  it('districts and contracts say what would open them, not the Pattern Book', () => {
    expect(rejectTextFor('district.paint', 'LOCKED')).toContain('Town Charter');
    expect(rejectTextFor('agreement.accept', 'LOCKED')).toContain('Town Charter');
    expect(rejectTextFor('district.paint', 'LOCKED')).not.toBe(rejectTextFor('agreement.accept', 'LOCKED'));
    expect(rejectTextFor('agreement.accept', 'NOT_FOUND')).toContain('no longer on the table');
    expect(rejectTextFor('agreement.accept', 'TOO_MANY')).toContain('contracts');
    expect(rejectTextFor('district.paint', 'TOO_MANY')).toContain('districts');
  });

  it('falls back to the general line for every other command and reason', () => {
    expect(rejectTextFor('build.place', 'LOCKED')).toBe(REJECT_TEXT.LOCKED);
    expect(rejectTextFor('district.paint', 'OUT_OF_BOUNDS')).toBe(REJECT_TEXT.OUT_OF_BOUNDS);
    expect(rejectTextFor(undefined, 'LOCKED')).toBe(rejectText('LOCKED'));
    expect(rejectTextFor('district.paint', undefined)).toBe(REJECT_TEXT.INVALID);
  });

  it('a refused undo of a contract reads right too', () => {
    expect(undoText.refused('NOT_FOUND', 'agreement.reopen')).toBe(
      'Could not undo that. That offer is no longer on the table. The post does not wait.',
    );
    expect(undoText.refused('CHANGED', 'agreement.reopen')).toBe(REJECT_TEXT.CHANGED);
    expect(undoText.refused('NOT_FOUND')).toBe(`Could not undo that. ${REJECT_TEXT.NOT_FOUND}`);
  });

  it('keeps the house voice', () => {
    for (const type of ['district.paint', 'agreement.accept'])
      for (const reason of ['LOCKED', 'NOT_FOUND', 'TOO_MANY'] as const)
        expect(rejectTextFor(type, reason)).not.toMatch(/\u2014|!/);
  });
});
