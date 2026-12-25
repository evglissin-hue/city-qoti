// The card for a finished Village project. It opens when the fanfare ends (app/projectsHook.ts),
// for both seats: the piece, how many pairs of hands raised it, what the town gets, and a button
// that takes the camera to it.
import { content } from '@qoti/content';
import type { Session } from '../../app/session';
import { Bunting } from '../art';
import { Glyph } from '../icons';

/** The sum of the volunteers its stages asked for: the "pairs of hands" the Chronicle counts too. */
export function handsOf(defId: string): number {
  return content.projectById.get(defId)?.stages.reduce((n, s) => n + s.volunteers, 0) ?? 0;
}

export function ProjectDonePanel({ session }: { session: Session }) {
  const done = session.ui.projectCard.value;
  if (!done) return null;
  const def = content.projectById.get(done.def);
  if (!def) return null;
  const close = () => (session.ui.projectCard.value = null);
  const site = session.mirror.buildings.get(done.siteId);
  const look = () => {
    if (site) {
      const b = content.buildingById.get(site.def);
      const [w, d] = b?.size ?? [1, 1];
      session.render?.focus(site.x + w / 2, site.z + d / 2);
    }
    close();
  };
  return (
    <div class="modal-backdrop letter-backdrop" onClick={(e) => e.target === e.currentTarget && close()}>
      <div
        class="rank-card project-card"
        role="dialog"
        aria-label={`${def.name}, finished`}
        data-testid="project-done"
      >
        <Bunting />
        <p class="kicker">Finished</p>
        <h2>{def.name}</h2>
        <p class="proj-hands" data-testid="project-done-hands">
          Built by {handsOf(def.id)} pairs of hands
        </p>
        <p class="proclamation" data-testid="project-done-gives">
          {def.gives}
        </p>
        <div class="actions">
          <button type="button" class="primary" data-testid="project-done-look" onClick={look}>
            <Glyph id="eye" /> Go and look
          </button>
          <button type="button" data-testid="project-done-close" onClick={close}>
            Later
          </button>
        </div>
      </div>
    </div>
  );
}
