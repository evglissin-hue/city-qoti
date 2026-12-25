// The picker's portraits (?scene=portraits), drawn by the game's own `thumbnails.ts` at the size a card shows
// them. `ids` in the address picks some (`ids=planter,rose-arch`), `kind=building` shows the buildings'; with
// neither it is every piece of decor.
import { content } from '@qoti/content';
import { thumbnail, type ThumbnailKind } from '../../client/src/render/thumbnails';

/** Fills the page with portraits in place of the gallery's own scene. */
export function runPortraits(q: URLSearchParams): void {
  const kind: ThumbnailKind = q.get('kind') === 'building' ? 'building' : 'decor';
  const all = (kind === 'building' ? content.buildings : content.decor).map((d) => d.id);
  const ids = q.get('ids')?.split(',') ?? all;
  const grid = document.createElement('div');
  Object.assign(grid.style, {
    position: 'fixed',
    inset: '0',
    overflow: 'auto',
    background: '#f4ead2',
    display: 'flex',
    flexWrap: 'wrap',
    alignContent: 'flex-start',
    gap: '10px',
    padding: '14px',
    font: '12px sans-serif',
  });
  for (const id of ids) {
    const card = document.createElement('figure');
    Object.assign(card.style, { margin: '0', width: '128px', textAlign: 'center' });
    const img = document.createElement('img');
    img.width = img.height = 128;
    const name = document.createElement('figcaption');
    name.textContent = id;
    card.append(img, name);
    grid.append(card);
    thumbnail(kind, id).subscribe((url) => {
      if (url) img.src = url;
    });
  }
  document.body.append(grid);
}
