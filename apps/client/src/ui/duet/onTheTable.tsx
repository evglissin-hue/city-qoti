// A coil of rope beside the card (ui/table/objects.ts): something in town wants two pairs of hands. It lies
// there while an act's moment waits, and opens its tag with the spot in view.
import type { Session } from '../../app/session';
import { duetTag, readTag } from '../../app/duet';
import { tagWords } from './duetWords';

const first = (s: Session) => s.mirror.duets.value?.ready[0] ?? null;

export function duetWaits(s: Session): boolean {
  const v = s.mirror.duets.value;
  return !!v && v.ready.length > 0 && v.now === null;
}

export function duetTitle(s: Session): string {
  const v = s.mirror.duets.value;
  const row = first(s);
  const w = v && row ? tagWords(s.mirror, v, row, s.seat) : null;
  return w ? `${w.title}. ${w.here}` : 'Something that takes two';
}

/** Another act, or the same one come again, is news. */
export function duetNews(s: Session): string {
  return (s.mirror.duets.value?.ready ?? []).map((r) => `${r[0]}:${r[1]}`).join();
}

export function openDuet(s: Session): void {
  const row = first(s);
  if (!row) return;
  if (duetTag.value === row[0]) duetTag.value = null;
  else readTag(s, row[0]);
}

/** The thing itself: 44 by 44. */
export function DuetPicture() {
  return (
    <svg class="pictogram" width="44" height="44" viewBox="0 0 44 44" aria-hidden="true">
      <ellipse class="flat rope-shade" cx="23" cy="34.5" rx="17" ry="4.6" />
      <path class="cord-ink laid" d="M31 24c6 2.6 10.6 6 8.6 9.4-1.4 2.4-5 2.2-7.4 1" />
      <path class="cord laid of-straw" d="M31 24c6 2.6 10.6 6 8.6 9.4-1.4 2.4-5 2.2-7.4 1" />
      {[0, 1, 2].map((i) => (
        <g key={i} transform={`translate(0 ${-i * 5})`}>
          <ellipse class="cord-ink laid" cx="20.5" cy="30" rx={14.4 - i * 0.8} ry="6" />
          <ellipse class="cord laid of-straw" cx="20.5" cy="30" rx={14.4 - i * 0.8} ry="6" />
          <path class="fine" d={`M9 ${33}l2.4-2.6M16 35.4l2-3M23.6 35.6l1.4-3.2M30.4 33.6l.6-3`} />
        </g>
      ))}
    </svg>
  );
}
