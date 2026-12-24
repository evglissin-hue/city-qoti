// The valley's turn as it lies on the table beside the day's card (ui/table/objects.ts): a forked hazel twig,
// which is what one takes out to ask the ground a question. It is there from the morning the three make up
// their minds until the day after they have done it, and it dips toward whatever is still to come.
import type { Session } from '../../app/session';

/** The thing itself: 44 by 44. */
export function TwigPicture({ session }: { session: Session }) {
  const moves = session.mirror.wilds.value?.moves ?? [];
  const over = moves.length > 0 && moves.every((m) => m.standing !== 'foretold');
  return (
    <svg class="pictogram" width="44" height="44" viewBox="0 0 44 44" aria-hidden="true">
      <g transform={over ? undefined : 'rotate(9 22 24)'}>
        <path class="cord-ink" d="M6.5 7.5C10 17 15.5 22 22 26.5C28.5 22 34 17 37.5 7.5M22 26.5L22.4 39" />
        <path class="twig" d="M6.5 7.5C10 17 15.5 22 22 26.5C28.5 22 34 17 37.5 7.5M22 26.5L22.4 39" />
        <path class="inked of-leaf" d="M11 15.5c-5.4.6-8.2-1.6-8.6-5.6 4.6-.6 7.8 1.4 8.6 5.6z" />
        <path class="inked of-leaf" d="M32.6 16.4c.4-5 3.4-7.6 8.4-7.2.4 4.8-3 7.6-8.4 7.2z" />
        <path class="fine" d="M9.6 14.4L4.6 11M34 15.2l5-4" />
      </g>
      {!over && <path class="fine" d="M14.6 39.4q3 2 7.6 2t7.6-2M17.8 36.4q2 1.2 4.4 1.2t4.4-1.2" />}
    </svg>
  );
}
