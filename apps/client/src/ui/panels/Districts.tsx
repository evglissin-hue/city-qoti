// The Districts book: each drawn district with its policy (the Ledger's control), its style and
// the restyle of what stands (the Hearth's), either seat free to use both. Words are in
// districtWords.ts. Draws nothing of its own on the map: the district brush does that.
import { content } from '@qoti/content';
import type { DistrictView } from '@qoti/sim';
import type { Session } from '../../app/session';
import { renameDistrict } from '../../input/districts';
import { districtTint } from '../../render/overlayDistrictDraw';
import { removeDistrictWithCare } from '../districtCare';
import { Meter, Frame } from './parts';
import { LaneTag } from './villageParts';
import {
  CALL_OFF_NOTE,
  OLD_TOWN_STYLE_LINE,
  RESTYLE_DONE,
  costLine,
  drawnByLine,
  emptyLines,
  eraLine,
  footLine,
  restyleProgress,
  styleEraTag,
  styleReached,
} from './districtWords';
import './districts.css';

const prompt = (session: Session) => (title: string, placeholder: string, max: number) =>
  new Promise<string | null>((resolve) => {
    session.ui.dialog.value = { kind: 'prompt', title, placeholder, max, resolve };
  });

function Policy({ session, d }: { session: Session; d: DistrictView }) {
  const set = (policy: DistrictView['policy']) =>
    session.submit({ t: 'district.setPolicy', id: d.id, policy });
  const options = [
    { id: null, name: 'No policy', line: 'The town treats it like any other ground.' },
    ...content.districtPolicies,
  ];
  const chosen = options.find((o) => o.id === d.policy) ?? options[0]!;
  return (
    <div class="district-col" data-testid={`district-policy-${d.id}`}>
      <h5>
        Policy <LaneTag lane="ledger" />
      </h5>
      <div class="district-options" role="radiogroup" aria-label={`Policy of ${d.name}`}>
        {options.map((o) => (
          <button
            key={o.id ?? 'none'}
            type="button"
            role="radio"
            aria-checked={d.policy === o.id}
            class={`district-option ${d.policy === o.id ? 'active' : ''}`}
            title={o.line}
            data-testid={`district-policy-${d.id}-${o.id ?? 'none'}`}
            onClick={() => d.policy !== o.id && set(o.id)}
          >
            {o.name}
          </button>
        ))}
      </div>
      <p class="small muted district-line">{chosen.line}</p>
    </div>
  );
}

function Style({ session, d }: { session: Session; d: DistrictView }) {
  const valleyEra = session.mirror.era.value?.era ?? 'old';
  const styles = content.styles.filter((s) => styleReached(s.era, valleyEra));
  // A restyle under way goes on under the newly picked style (the sim keeps the work paid for);
  // only "Call it off" stops it. Picking "As the land suggests" has nothing to restyle to.
  const restyling = !!d.restyle && d.restyle.left > 0;
  const set = (style: string | null) =>
    session.submit({ t: 'district.setStyle', id: d.id, style, restyle: restyling && style !== null });
  const chosen = content.styleById.get(d.style ?? '');
  return (
    <div class="district-col" data-testid={`district-style-${d.id}`}>
      <h5>
        Style <LaneTag lane="hearth" />
      </h5>
      <div class="district-options" role="radiogroup" aria-label={`Style of ${d.name}`}>
        <button
          type="button"
          role="radio"
          aria-checked={d.style === null}
          class={`district-option ${d.style === null ? 'active' : ''}`}
          title="Each building takes the style its ground suggests."
          data-testid={`district-style-${d.id}-none`}
          onClick={() => d.style !== null && set(null)}
        >
          As the land suggests
        </button>
        {styles.map((s) => {
          const tag = styleEraTag(s.era);
          return (
            <button
              key={s.id}
              type="button"
              role="radio"
              aria-checked={d.style === s.id}
              class={`district-option ${d.style === s.id ? 'active' : ''}`}
              title={s.blurb}
              data-testid={`district-style-${d.id}-${s.id}`}
              onClick={() => d.style !== s.id && set(s.id)}
            >
              {s.name}
              {tag && <span class="district-era-tag"> {tag}</span>}
            </button>
          );
        })}
      </div>
      {chosen && <p class="small muted district-line">{chosen.blurb}</p>}
      <Restyle session={session} d={d} />
    </div>
  );
}

function Restyle({ session, d }: { session: Session; d: DistrictView }) {
  if (d.style === null) return null;
  if (d.policy === 'old-town')
    return (
      <p class="small muted district-line" data-testid={`district-oldtown-${d.id}`}>
        {OLD_TOWN_STYLE_LINE}
      </p>
    );
  const style = content.styleById.get(d.style);
  const r = d.restyle;
  const go = (restyle: boolean) =>
    session.submit({ t: 'district.setStyle', id: d.id, style: d.style, restyle });
  if (r && r.left > 0) {
    const short = (r as { short?: string }).short;
    return (
      <div class="district-restyle" data-testid={`district-restyle-${d.id}`}>
        <Meter
          value={r.done / (r.done + r.left)}
          note={`${r.done} of ${r.done + r.left}`}
          testid={`district-meter-${d.id}`}
        />
        <p class="small" data-testid={`district-progress-${d.id}`}>
          {restyleProgress({ done: r.done, left: r.left, short })}
        </p>
        <button
          type="button"
          class="small"
          data-testid={`district-calloff-${d.id}`}
          onClick={() => go(false)}
        >
          Call it off
        </button>
        <p class="small muted district-line">{CALL_OFF_NOTE}</p>
      </div>
    );
  }
  if (r && r.left === 0)
    return (
      <p class="small muted district-line" data-testid={`district-restyle-done-${d.id}`}>
        {RESTYLE_DONE}
      </p>
    );
  return (
    <div class="district-restyle">
      <button type="button" data-testid={`district-restyle-go-${d.id}`} onClick={() => go(true)}>
        Restyle what stands
      </button>
      <p class="small muted district-line" data-testid={`district-cost-${d.id}`}>
        {costLine(style?.era)}
      </p>
    </div>
  );
}

function District({ session, d }: { session: Session; d: DistrictView }) {
  const solo = session.target.mode === 'solo';
  const drawn = drawnByLine(session.mirror.seats.value, d.drawnBy, session.seat, solo);
  return (
    <li class="district" data-testid={`district-${d.id}`}>
      <header class="district-head">
        <span class="district-swatch" style={{ background: districtTint(d.id) }} aria-hidden="true" />
        <button
          type="button"
          class="district-name"
          title="Rename"
          data-testid={`district-name-${d.id}`}
          onClick={() => void renameDistrict(prompt(session), (cmd) => session.submit(cmd), d)}
        >
          {d.name}
        </button>
        {d.renamedBy !== undefined && (
          <button
            type="button"
            class="district-generated"
            title="Go back to the name the town gave it"
            data-testid={`district-generated-${d.id}`}
            onClick={() => session.submit({ t: 'district.rename', id: d.id, name: '' })}
          >
            Use the generated name
          </button>
        )}
        <span class="small muted">
          {d.tiles} {d.tiles === 1 ? 'tile' : 'tiles'}
        </span>
      </header>
      <p class="small muted district-era">
        {eraLine(d.era)}
        {drawn ? `. ${drawn}` : ''}
      </p>
      <div class="district-cols">
        <Policy session={session} d={d} />
        <Style session={session} d={d} />
      </div>
      <button
        type="button"
        class="district-remove"
        data-testid={`district-remove-${d.id}`}
        onClick={() => void removeDistrictWithCare(session, d)}
      >
        Remove this district
      </button>
    </li>
  );
}

export function DistrictsPanel({ session }: { session: Session }) {
  const list = session.mirror.districts.value;
  const solo = session.target.mode === 'solo';
  const close = () => (session.ui.panel.value = null);
  const [first, second] = emptyLines(solo);
  return (
    <Frame
      id="districts"
      class="book-panel districts"
      icon="district"
      kicker="The town's shape"
      title="Districts"
      onClose={close}
    >
      {list.length === 0 ? (
        <div class="districts-empty" data-testid="districts-empty">
          <p>{first}</p>
          <p class="muted">{second}</p>
          <button
            type="button"
            data-testid="districts-brush"
            onClick={() => session.tools?.select('district')}
          >
            Take out the district brush
          </button>
        </div>
      ) : (
        <ul class="district-list">
          {list.map((d) => (
            <District key={d.id} session={session} d={d} />
          ))}
        </ul>
      )}
      <p class="small muted districts-foot" data-testid="districts-foot">
        {footLine(list.length)}
        {list.length > 0 && (
          <>
            {' '}
            <button
              type="button"
              class="link"
              data-testid="districts-brush"
              onClick={() => session.tools?.select('district')}
            >
              Take out the district brush
            </button>
          </>
        )}
      </p>
    </Frame>
  );
}
