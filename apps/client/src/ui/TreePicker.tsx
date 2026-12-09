// P9G: the Tree tool's picker: a card with a small picture for each species in the tree table.
// Planting is free, so a card carries the tree's own line instead of a cost.
import type { JSX } from 'preact';
import type { Session } from '../app/session';
import type { Tool } from '../input/tool';
import { TREES } from '../render/treeTable';
import { Thumb } from './pickerCards';

export function TreePicker({
  session,
  tool,
  kinds,
}: {
  session: Session;
  tool: Tool;
  /** The tool group's kinds, leading the picker's head row (as the decor picker does). */
  kinds?: JSX.Element | null | undefined;
}) {
  return (
    <div class="picker panel decor-picker tree-picker" data-testid="tree-picker">
      <div class="picker-groups">
        {kinds}
        {tool.hint && <span class="muted hint">{tool.hint}</span>}
      </div>
      <div class="picker-cards">
        {TREES.map((t) => {
          const on = tool.variant?.value === t.id;
          return (
            <button
              key={t.id}
              type="button"
              class={`card small ${on ? 'active' : ''}`}
              aria-pressed={on}
              data-testid={`variant-${t.id}`}
              title={t.line}
              onClick={() => session.tools?.select(tool.id, t.id)}
            >
              <Thumb kind="tree" id={t.id} />
              <span class="card-text">
                <strong>{t.name}</strong>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
