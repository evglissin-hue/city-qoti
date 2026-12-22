import type { AgreementView, Command, SimEvent } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { mockAgreement } from '../ui/mocks/contracts';
import { mockView } from '../ui/mocks/session';
import { Mirror } from './mirror';
import { UndoStack } from './undo';

// Taking an offer on and declining it both undo through agreement.reopen; the sim's answers are
// written by hand here (the same events the agreements handlers emit).
function rig() {
  const mirror = new Mirror();
  mirror.load(mockView());
  const undo = new UndoStack(0);
  let seq = 0;
  const sent: Command[] = [];
  const raw = (cmd: Command) => {
    sent.push(cmd);
    return ++seq;
  };
  const play = (cmd: Command, list: AgreementView[]) => {
    const before = undo.prepare(cmd, mirror);
    const s = raw(cmd);
    if (before) undo.submitted(s, cmd, before, mirror.lastTurn.value);
    const t = mirror.lastTurn.value + 1;
    undo.sawTurn({ t, cmds: [{ seat: 0, seq: s, cmd }] });
    const events: SimEvent[] = [{ e: 'agreements.updated', a: list }];
    undo.observe(mirror.apply({ t, events, patches: [] }), mirror);
  };
  const happen = (list: AgreementView[]) => {
    const events: SimEvent[] = [{ e: 'agreements.updated', a: list }];
    undo.observe(mirror.apply({ t: mirror.lastTurn.value + 1, events, patches: [] }), mirror);
  };
  return { mirror, undo, raw, sent, play, happen };
}

describe('undo for a contract answer', () => {
  it('accept: reopens the offer, and the stack empties', () => {
    const r = rig();
    r.play({ t: 'agreement.accept', id: 1 }, [mockAgreement({ status: 'accepted', acceptedBy: 0 })]);
    expect(r.undo.size.value).toBe(1);
    expect(r.undo.peek()?.inverse[0]).toEqual({ t: 'agreement.reopen', id: 1 });
    expect(r.undo.undo(r.mirror, r.raw)).toMatchObject({ ok: true, label: 'taking on the contract' });
    expect(r.sent.pop()).toEqual({ t: 'agreement.reopen', id: 1 });
    expect(r.undo.size.value).toBe(0);
  });

  it('decline: reopens the offer', () => {
    const r = rig();
    r.play({ t: 'agreement.decline', id: 1 }, [mockAgreement({ status: 'declined' })]);
    expect(r.undo.undo(r.mirror, r.raw)).toMatchObject({ ok: true, label: 'declining the contract' });
    expect(r.sent.pop()).toEqual({ t: 'agreement.reopen', id: 1 });
  });

  it('refuses once goods went on an accepted contract, without leaving the stack stuck', () => {
    const r = rig();
    r.play({ t: 'agreement.accept', id: 1 }, [mockAgreement({ status: 'accepted', acceptedBy: 0 })]);
    r.play({ t: 'agreement.decline', id: 2 }, [
      mockAgreement({ status: 'accepted', acceptedBy: 0 }),
      mockAgreement({ id: 2, status: 'declined' }),
    ]);
    r.happen([
      mockAgreement({ status: 'accepted', acceptedBy: 0, delivered: 6 }),
      mockAgreement({ id: 2, status: 'declined' }),
    ]);
    // The decline on top still undoes; the accept under it is refused as changed, and is gone.
    expect(r.undo.undo(r.mirror, r.raw)).toMatchObject({ ok: true });
    expect(r.undo.undo(r.mirror, r.raw)).toEqual({ ok: false, reason: 'CHANGED' });
    expect(r.undo.size.value).toBe(0);
    expect(r.undo.undo(r.mirror, r.raw)).toEqual({ ok: false, reason: 'EMPTY' });
  });

  it('a reopen the sim refuses (the wait ran out) is undo trouble, and the next undo is not blocked', () => {
    const r = rig();
    r.play({ t: 'agreement.decline', id: 1 }, [mockAgreement({ status: 'declined' })]);
    const out = r.undo.undo(r.mirror, r.raw);
    expect(out).toMatchObject({ ok: true });
    const seq = out.ok ? out.seqs[0]! : -1;
    expect(r.undo.undoSeqs.has(seq)).toBe(true);
    // The sim answers NOT_FOUND: the seq leaves the in-flight set and the stack is empty, not stuck.
    r.undo.observe(
      r.mirror.apply({
        t: r.mirror.lastTurn.value + 1,
        events: [{ e: 'command.rejected', seat: 0, seq, reason: 'NOT_FOUND' }],
        patches: [],
      }),
      r.mirror,
    );
    expect(r.undo.undoSeqs.has(seq)).toBe(false);
    expect(r.undo.size.value).toBe(0);
    // A later answer undoes fresh.
    r.play({ t: 'agreement.decline', id: 3 }, [mockAgreement({ id: 3, status: 'declined' })]);
    expect(r.undo.undo(r.mirror, r.raw)).toMatchObject({ ok: true });
  });

  it('a rejected answer leaves nothing to undo', () => {
    const r = rig();
    const cmd: Command = { t: 'agreement.accept', id: 1 };
    const before = r.undo.prepare(cmd, r.mirror)!;
    const s = r.raw(cmd);
    r.undo.submitted(s, cmd, before, r.mirror.lastTurn.value);
    r.undo.observe(
      r.mirror.apply({
        t: r.mirror.lastTurn.value + 1,
        events: [{ e: 'command.rejected', seat: 0, seq: s, reason: 'TOO_MANY' }],
        patches: [],
      }),
      r.mirror,
    );
    expect(r.undo.size.value).toBe(0);
  });
});
