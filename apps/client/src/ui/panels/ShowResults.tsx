// P7J: the County Show's results card (docs/build/cycle-p7j-county-show.md). At 21:00 on the show's
// day the judge reads the results on the town hall's step: each class with its rosette (or none) and
// the judge's note in the house voice, Best Village last, then the County's letter. A moment card: it
// opens when the rosette stinger ends. Words are content (`showNotes`, `showWords`), picked by a hash
// of the year and the class so both seats read the same.
import { content, showNotes, showWords } from '@qoti/content';
import type { ShowResultView } from '@qoti/sim';
import type { Session } from '../../app/session';
import { hash2 } from '../../render/coords';
import './show.css';

export const ROSETTE_WORD = ['No rosette', 'Highly commended', 'Third', 'Second', 'First'] as const;
const ROSETTE_FILL = ['transparent', '#3f8f5a', '#e8b12e', '#c8403a', '#2f5f9f'] as const;
const LANE_WORD = { ledger: 'The Ledger', hearth: 'The Hearth', shared: 'Together' } as const;

/** The judge's note on a class: by how it went, the same on both seats. */
export function judgeNote(year: number, cls: string, rosette: number, town: string): string {
  const notes = showNotes.find((n) => n.cls === cls);
  if (!notes) return '';
  const band = rosette >= 3 ? notes.top : rosette >= 1 ? notes.mid : notes.none;
  const i = Math.floor(hash2(year, cls.length * 31 + cls.charCodeAt(0), 211) * band.length);
  return band[i]!.replaceAll('{town}', town);
}

/** The County's letter under the results. */
export function countyLetter(r: ShowResultView, town: string): string {
  const n = r.classes.filter((c) => c.rosette > 0).length;
  const kind = r.prize ? 'best' : n > 0 ? 'some' : 'none';
  const list = showWords.letter[kind];
  const text = list[Math.floor(hash2(r.year, 7, 223) * list.length)]!;
  const prize = r.prize ? (content.decorById.get(r.prize)?.name ?? r.prize).toLowerCase() : '';
  return text
    .replaceAll('{town}', town)
    .replaceAll('{rosettes}', `${n} ${n === 1 ? 'rosette' : 'rosettes'}`)
    .replaceAll('{prize}', prize);
}

export function Rosette({ rank, size = 30 }: { rank: number; size?: number }) {
  if (rank <= 0)
    return (
      <svg class="rosette none" width={size} height={size} viewBox="0 0 30 30" aria-hidden="true">
        <circle cx="15" cy="13" r="9" fill="none" stroke="currentColor" stroke-dasharray="2 3" />
      </svg>
    );
  const fill = ROSETTE_FILL[rank]!;
  const petals = Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2;
    return <circle key={i} cx={15 + Math.cos(a) * 7.5} cy={13 + Math.sin(a) * 7.5} r="3.6" fill={fill} />;
  });
  return (
    <svg class="rosette" width={size} height={size} viewBox="0 0 30 30" aria-hidden="true">
      <path d="M11 18 L8 29 L12 26 L14 19 Z M19 18 L22 29 L18 26 L16 19 Z" fill={fill} />
      {petals}
      <circle cx="15" cy="13" r="6.5" fill={fill} stroke="#fff8" stroke-width="1.5" />
      <circle cx="15" cy="13" r="2.6" fill="#e8c24a" />
    </svg>
  );
}

export function ShowResultsPanel({ session }: { session: Session }) {
  const r = session.ui.showCard.value;
  if (!r) return null;
  const close = () => (session.ui.showCard.value = null);
  const storm = session.mirror.weather.value?.today === 'storm';
  return (
    <div class="modal-backdrop letter-backdrop" onClick={(e) => e.target === e.currentTarget && close()}>
      <ShowResultsCard
        result={r}
        town={session.mirror.settings.value.townName}
        storm={storm}
        onClose={close}
      />
    </div>
  );
}

export function ShowResultsCard({
  result: r,
  town,
  storm,
  onClose,
}: {
  result: ShowResultView;
  town: string;
  storm?: boolean;
  onClose: () => void;
}) {
  const def = content.show;
  if (!def) return null;
  const won = r.classes.filter((c) => c.rosette > 0).length;
  const prize = r.prize ? content.decorById.get(r.prize) : undefined;
  return (
    <div
      class="show-results"
      role="dialog"
      aria-label={`${def.name}: ${won} rosettes`}
      data-testid="show-results"
    >
      <p class="kicker">
        {def.name}, year {r.year + 1}
      </p>
      <h2>The results</h2>
      {storm && <p class="small muted show-storm">{showWords.storm}</p>}
      <ol class="show-classes">
        {def.classes.map((cls) => {
          const c = r.classes.find((x) => x.cls === cls.id);
          const rank = c?.rosette ?? 0;
          return (
            <li
              key={cls.id}
              class={`show-class lane-${cls.lane}${cls.lane === 'shared' ? ' best' : ''}`}
              data-testid={`show-class-${cls.id}`}
              data-rosette={rank}
            >
              <Rosette rank={rank} />
              <div class="show-class-text">
                <p class="show-class-head">
                  <b>{cls.name}</b>
                  <span class="show-rank">{ROSETTE_WORD[rank]}</span>
                  <span class="show-lane">{LANE_WORD[cls.lane]}</span>
                </p>
                <p class="show-note">"{judgeNote(r.year, cls.id, rank, town)}"</p>
              </div>
            </li>
          );
        })}
      </ol>
      {prize && (
        <p class="show-prize" data-testid="show-prize">
          The {prize.name.toLowerCase()} is yours to place: find it with the decor, in either lens.
        </p>
      )}
      <div class="show-letter" data-testid="show-letter">
        <p>{countyLetter(r, town)}</p>
        <p class="signature">{showWords.signature}</p>
      </div>
      <div class="actions">
        <button type="button" class="primary" data-testid="show-results-close" onClick={onClose}>
          Pin them up
        </button>
      </div>
    </div>
  );
}
