// The suits of the deck (packages/content/src/undertakings.ts): each a pictogram on a ground of its own
// color, so that two cards of one suit are seen to belong together from across the table.
import { type Suit, suitById, suits } from '@qoti/content';
import { draw } from '../icons';

// prettier-ignore
const DRAWN: Readonly<Record<Suit, string>> = {
  drop: 'river M12 2.4c4.8 5.6 7.2 9 7.2 12.4a7.2 7.2 0 0 1-14.4 0C4.8 11.4 7.2 8 12 2.4z | hi M8.2 14.8c.1 2.1 1.2 3.5 3 3.9',
  feather: 'white M20.6 2.8C12.4 3 6.4 8 5.4 16.8c8.4.2 14.4-5 15.2-14z | fine M3.4 21.2 15.8 8.2M9.4 15h4.4M12 12.2h4.6',
  fiddle: 'wood M12 8.2c2.5 0 4 1.4 4 3.2 0 1.1-.7 1.7-.7 2.5s1.8 1.6 1.8 3.9c0 2.7-2.3 4.2-5.1 4.2s-5.1-1.5-5.1-4.2c0-2.3 1.8-3.1 1.8-3.9s-.7-1.4-.7-2.5c0-1.8 1.5-3.2 4-3.2z ^38 | bark #10.9,1,2.2,10.4,.7 ^38 | fine M10 14.6v3.4M14 14.6v3.4 ^38',
  hammer: 'wood #10.7,7,2.7,15,1.2 ^42 | slate #4.8,3.2,14.4,6,1.2 ^42 | hi M7.4 5.2h4 ^42',
  key: '+gold @7.6,7.6,3.8 | +gold M10.4 10.4l9.4 9.4M15 15l2.8-2.8M18.2 18.2l2.6-2.6',
  kite: 'red M14.4 1.8l7 8-9.8 6.6-4.8-9z | fine M14.4 1.8l-2.8 14.6M6.8 7.4l14.6 2.4 | =gold M11.6 16.4c-1 2.6-3.4 1.2-4.4 3s-2.8 1.8-4 1',
  leaf: 'leaf M4.6 19.6C2.8 9.4 9 3.4 20.6 3.2c.6 11.8-5.6 18-16 16.4z | fine M3 21.2 15 9.2M8.6 15.6v-5M11.8 12.4h4.8',
  moon: 'straw M14.6 2.6a9.7 9.7 0 1 0 6.8 14.8A8.6 8.6 0 0 1 14.6 2.6z',
  penny: 'gold @12,12,9 | fine @12,12,6.2 | ~bark M12 8l3.2 4-3.2 4-3.2-4z | hi M5.6 9.6c.7-1.8 1.8-2.9 3.4-3.8',
  road: 'straw M9.2 2.6h5.6L20.6 21.4H3.4z | fine M12 5.2v2.6M12 10.4v3.2M12 16.4v3.2',
  spoon: 'wood #10.8,10,2.4,12.4,1.1 ^38 | wood @12,7,4.6,5.6 ^38 | ~bark @12,7.4,2.5,3.3 ^38',
};

/** A suit's mark on its roundel. `named` for where it stands alone: it says what it is when it is asked. */
export function Pip({ suit, named, class: cls }: { suit: Suit; named?: boolean; class?: string }) {
  const def = suitById.get(suit);
  const title = named && def ? `${def.many}: ${def.about}` : undefined;
  return (
    <span
      class={`suit-pip suit-${suit} ${cls ?? ''}`}
      title={title}
      {...(title ? { role: 'img', 'aria-label': title } : { 'aria-hidden': true })}
    >
      {draw(DRAWN[suit])}
    </span>
  );
}

export const pipIds: readonly Suit[] = suits.map((s) => s.id);
