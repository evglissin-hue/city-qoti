// The row of things beside the card (objects.ts): they lie half under its upper edge, so an empty table
// has no row at all and a full one is four small pictures and no words.
import { useState } from 'preact/hooks';
import type { Session } from '../../app/session';
import { isNews, markPickedUp, objectsShown, tableObjects, type TableObject } from './objects';

export function TableThings({
  session,
  objects = tableObjects,
}: {
  session: Session;
  objects?: readonly TableObject[];
}) {
  // What was picked up is remembered outside the signals: this asks for a fresh look after a click.
  const [, look] = useState(0);
  const lying = objectsShown(session, objects);
  if (lying.length === 0) return null;
  return (
    <div class="table-things" role="group" aria-label="Beside the card" data-testid="table-things">
      {lying.map((o, i) => {
        const title = o.title(session);
        const news = isNews(session, o);
        return (
          <span key={o.id} class="table-thing" style={{ '--lean': `${[-5, 4, -3, 6][i % 4]}deg` }}>
            <button
              type="button"
              class={`thing-pick ${news ? 'news' : ''}`}
              data-testid={`table-object-${o.id}`}
              data-news={news}
              title={title}
              aria-label={`${title.replace(/\n/g, ', ')}${news ? ' (new)' : ''}`}
              onClick={() => {
                markPickedUp(session, o);
                o.open(session);
                look((n) => n + 1);
              }}
            >
              <o.Picture session={session} />
              {news && <i class="thing-news" aria-hidden="true" />}
            </button>
            {o.Slip && (
              <span class="thing-slip">
                <o.Slip session={session} />
              </span>
            )}
          </span>
        );
      })}
    </div>
  );
}
