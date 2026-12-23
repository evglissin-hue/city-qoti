// The row of things beside the card (objects.ts): each a small picture at its own angle, and no words.
import type { Session } from '../../app/session';
import { tableObjects } from './objects';
import './things.css';

export function TableThings({ session }: { session: Session }) {
  const lying = tableObjects.filter((o) => o.shown(session));
  // A book or a card in front of the valley has the corner to itself.
  if (lying.length === 0 || session.ui.panel.value !== null) return null;
  return (
    <div class="table-things" role="group" aria-label="On the table" data-testid="table-things">
      {lying.map((o, i) => (
        <button
          key={o.id}
          type="button"
          class="thing-pick"
          style={{ '--lean': `${[-5, 4, -3, 6][i % 4]}deg` }}
          data-testid={`table-object-${o.id}`}
          title={o.title(session)}
          aria-label={o.title(session)}
          onClick={() => o.open(session)}
        >
          <o.Picture session={session} />
        </button>
      ))}
    </div>
  );
}
