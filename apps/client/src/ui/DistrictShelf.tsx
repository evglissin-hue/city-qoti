import { content } from '@qoti/content';
import type { Session } from '../app/session';
import { INPUT_COPY } from '../input/copy';
import { lowestFreeDistrictId, renameDistrict } from '../input/districts';
import { districtTint } from '../render/overlayDistrictDraw';

/**
 * What the district brush paints, on a small shelf over the bar while the tool is out: a chip for
 * each district, a new one, the eraser and, for the district in hand, Rename.
 */
export function DistrictShelf({ session, hint }: { session: Session; hint?: string }) {
  const districts = session.mirror.districts.value;
  const brush = session.ui.districtBrush;
  const picked = brush.value;
  // A district that has gone is no longer in hand; the brush falls back to a new one.
  const selected = typeof picked === 'number' ? districts.find((d) => d.id === picked) : undefined;
  const full = lowestFreeDistrictId(districts) === 0;
  const prompt = (title: string, placeholder: string, max: number) =>
    new Promise<string | null>((resolve) => {
      session.ui.dialog.value = { kind: 'prompt', title, placeholder, max, resolve };
    });
  return (
    <div class="variants panel district-shelf" data-testid="district-shelf">
      {districts.map((d) => (
        <button
          key={d.id}
          type="button"
          class={selected?.id === d.id ? 'active' : ''}
          aria-pressed={selected?.id === d.id}
          data-testid={`district-chip-${d.id}`}
          onClick={() => (brush.value = d.id)}
        >
          <i class="district-swatch" style={{ background: districtTint(d.id) }} aria-hidden="true" />
          {d.name}
        </button>
      ))}
      <button
        type="button"
        class={picked === 'new' || (typeof picked === 'number' && !selected) ? 'active' : ''}
        disabled={full}
        title={full ? INPUT_COPY.districtFullTitle(content.districts.max) : INPUT_COPY.districtNew}
        data-testid="district-new"
        onClick={() => (brush.value = 'new')}
      >
        New district
      </button>
      <button
        type="button"
        class={picked === 'erase' ? 'active' : ''}
        title={INPUT_COPY.districtErase}
        data-testid="district-erase"
        onClick={() => (brush.value = 'erase')}
      >
        Erase
      </button>
      {selected && (
        <button
          type="button"
          data-testid="district-rename"
          title={INPUT_COPY.districtRename(selected.name)}
          onClick={() => void renameDistrict(prompt, (cmd) => session.submit(cmd), selected)}
        >
          Rename
        </button>
      )}
      {hint && <span class="muted hint">{hint}</span>}
    </div>
  );
}
