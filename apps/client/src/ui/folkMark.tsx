// Two marks of the top bar's that stand for people: the Folk mark (the people pictogram, on its
// roundel like every reading's) and the valley's mood as a face, painted in the mood's own color with
// a mouth to match, so it reads without the word beside it.
import type { MoodBand } from '@qoti/sim';
import { ToolIcon } from './icons';

export function FolkMark({ class: cls }: { class?: string }) {
  return (
    <span class={`folk-mark glyph ${cls ?? ''}`} aria-hidden="true">
      <ToolIcon id="people" fallback="" />
    </span>
  );
}

/** The mouth for each band, from low to glowing. */
const MOUTH: Record<MoodBand, string> = {
  0: 'M7.8 17.2c1-2 2.5-3 4.2-3s3.2 1 4.2 3',
  1: 'M8.2 16.4c1-1.1 2.3-1.6 3.8-1.6s2.8.5 3.8 1.6',
  2: 'M8.2 15.4h7.6',
  3: 'M7.6 14.2c1 1.8 2.5 2.7 4.4 2.7s3.4-.9 4.4-2.7',
  4: 'M7 13.6h10c-.4 2.9-2.3 4.6-5 4.6s-4.6-1.7-5-4.6z',
};

/** The mood as a face (`band-0` low to `band-4` glowing). */
export function MoodFace({ band }: { band: MoodBand }) {
  return (
    <span class={`mood-face band-${band}`} aria-hidden="true">
      <svg viewBox="0 0 24 24" class="pictogram">
        <circle class="inked" cx="12" cy="12" r="10.2" />
        <path
          class="flat of-ink"
          d="M8.6 7.9a1.35 1.5 0 1 0 0 3 1.35 1.5 0 0 0 0-3zM15.4 7.9a1.35 1.5 0 1 0 0 3 1.35 1.5 0 0 0 0-3z"
        />
        <path class={band === 4 ? 'inked of-white' : 'line'} d={MOUTH[band]} />
      </svg>
    </span>
  );
}
