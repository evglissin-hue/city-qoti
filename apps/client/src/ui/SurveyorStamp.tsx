/**
 * The County's own stamp: Tobias Merriweather, the surveyor who writes the first notes and every note
 * on what is new, before the hills he has measured. A resident's letter carries their portrait
 * (`Portrait.tsx`); Tobias lives nowhere in the valley, so he is drawn here.
 */
export function SurveyorStamp() {
  return (
    <svg class="surveyor" viewBox="0 0 56 62" aria-hidden="true">
      <rect width="56" height="62" class="sky" />
      <circle cx="44" cy="13" r="6.5" class="sun" />
      <path class="far" d="M0 40c8-9 15-8 22-3s16-7 34-4v29H0z" />
      <path class="near" d="M0 49c10-6 20-6 28-2s18-1 28-3v18H0z" />
      {/* Coat, shirt and tie. */}
      <path class="coat" d="M5 63c.6-10.5 7-14.4 14.4-15.400h17.200C44 48.6 50.4 52.5 51 63z" />
      <path class="shirt" d="M22.5 46.5 28 55.500l5.5-9z" />
      <path class="tie" d="M26.6 50.500h2.800l2 12.500h-6.800z" />
      <path class="line" d="M19.5 47.8 24.5 58M36.5 47.8 31.5 58" />
      {/* Ears, face, sideburns, cheeks. */}
      <circle cx="16.8" cy="33" r="2.7" class="skin" />
      <circle cx="39.2" cy="33" r="2.7" class="skin" />
      <path class="skin" d="M17.4 25h21.200v10.500c0 7.3-4.6 12-10.6 12s-10.6-4.7-10.6-12z" />
      <path
        class="hair"
        d="M17.9 25h3.300v9.200c-2 0-3.2-1.3-3.3-3.200zM38.1 25h-3.300v9.200c2 0 3.2-1.3 3.3-3.200z"
      />
      <circle cx="21.6" cy="37" r="2.2" class="cheek" />
      <circle cx="34.4" cy="37" r="2.2" class="cheek" />
      {/* Brows, spectacles, eyes, nose. */}
      <path class="brow" d="M20.8 27.200c1.3-1.1 3.4-1.2 4.8-.3M35.2 27.200c-1.3-1.1-3.4-1.2-4.8-.3" />
      <circle cx="23.3" cy="31.4" r="3.4" class="glass" />
      <circle cx="32.7" cy="31.4" r="3.4" class="glass" />
      <path class="line" d="M26.7 31c.8-.6 1.8-.6 2.6 0" />
      <circle cx="23.7" cy="31.6" r="1" class="eye" />
      <circle cx="32.3" cy="31.6" r="1" class="eye" />
      <path class="line" d="M28 33.200c-1.2 1.5-1 2.7.6 2.7" />
      {/* The mustache he is known for. */}
      <path
        class="mustache"
        d="M28 38.200c-1.8-1.6-5-1.4-6.8.7-1 1.2-2.3 1.5-3.7.9.7 2.7 3.4 4 6.3 3.4 1.9-.4 3.3-1.3 4.2-2.5.9 1.2 2.3 2.1 4.2 2.5 2.9.6 5.6-.7 6.3-3.4-1.4.6-2.7.3-3.7-.9-1.8-2.1-5-2.3-6.8-.7z"
      />
      {/* The bowler. */}
      <path class="hat" d="M17.6 22.600C17 13.2 21 8.4 28 8.400s11 4.8 10.4 14.200z" />
      <path class="band" d="M17.5 18.600h21l.1 4H17.400z" />
      <path
        class="hat"
        d="M12.4 21.600c4.4 2.6 26.8 2.6 31.2 0 1.9-.2 2.3 2.3.6 3.3-6 3-26.4 3-32.4 0-1.7-1-1.3-3.5.6-3.300z"
      />
      <path class="light" d="M21.3 16.200c.4-2.5 1.7-4.1 3.7-4.8" />
    </svg>
  );
}
