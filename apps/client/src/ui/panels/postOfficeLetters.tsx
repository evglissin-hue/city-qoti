// The post office's inspector section: the offers waiting and the contracts under way, one line each,
// with a way to the trade page where they are answered.
import type { Session } from '../../app/session';
import { NO_LETTERS, postLine } from './contractWords';
import './contracts.css';

export function PostOfficeLetters({ session }: { session: Session }) {
  const list = session.mirror.agreements.value.filter(
    (a) => a.status === 'offered' || a.status === 'accepted',
  );
  const open = () => {
    session.ui.balancesTab.value = 'trade';
    session.ui.panel.value = 'balances';
  };
  return (
    <section class="post-letters" data-testid="post-letters">
      <h5 class="small muted">Letters</h5>
      {list.length === 0 ? (
        <p class="small muted" data-testid="post-letters-none">
          {NO_LETTERS}
        </p>
      ) : (
        <ul>
          {list.map((a) => (
            <li key={a.id} class="small" data-testid={`post-letter-${a.id}`}>
              {postLine(a)}
            </li>
          ))}
        </ul>
      )}
      <button type="button" class="ghost-button" data-testid="post-letters-open" onClick={open}>
        Open the trade page
      </button>
    </section>
  );
}
