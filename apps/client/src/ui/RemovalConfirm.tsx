import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { removalRequest } from '../input/removal';
import { MemoryLines } from './memories/MemoryLines';

/**
 * Asks before something is taken away: the partner's handmade work, with an optional reason sent to them,
 * and what happened at a place, written out. With nobody to give a reason to, the answer under the hand is
 * the one that keeps it.
 */
export function RemovalConfirm() {
  const req = removalRequest.value;
  const [reason, setReason] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const keep = useRef<HTMLButtonElement>(null);
  // With the render that shows the question, so nothing typed in its first frame is wiped.
  useLayoutEffect(() => {
    setReason('');
    (input.current ?? keep.current)?.focus();
  }, [req]);
  if (!req) return null;
  const submit = (e: Event) => {
    e.preventDefault();
    req.resolve(reason.trim());
  };
  return (
    <div class="modal-backdrop" role="dialog" aria-modal="true">
      <form
        class={`panel modal${req.stake ? ' stake-ask' : ''}`}
        onSubmit={submit}
        data-testid="removal-confirm"
        onKeyDown={(e) => {
          if (e.key === 'Escape') req.resolve(null);
        }}
      >
        <h3>{req.title}</h3>
        {req.stake && <MemoryLines stake={req.stake} />}
        <p>{req.body}</p>
        {req.placeholder !== null && (
          <input
            ref={input}
            value={reason}
            maxLength={120}
            placeholder={req.placeholder}
            data-testid="removal-reason"
            onInput={(e) => setReason((e.target as HTMLInputElement).value)}
          />
        )}
        <div class="actions">
          <button type="button" ref={keep} onClick={() => req.resolve(null)} data-testid="removal-keep">
            {req.cancel}
          </button>
          <button type="submit" class="danger" data-testid="removal-ok">
            {req.ok}
          </button>
        </div>
      </form>
    </div>
  );
}
