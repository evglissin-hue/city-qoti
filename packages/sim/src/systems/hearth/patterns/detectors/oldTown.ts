// Old Town (docs/spec/18-eras.md, Old Town; the wave notes, Ruling 30): a gathering place (a well,
// the Market Square or a fountain) with `buildings` or more buildings of an earlier era than the
// valley's within `reach` tiles, and no restyled building among those in reach. Anchored on the
// gathering place; its members are the older buildings, so one of them going changes the site and
// the count falling under `buildings` ends it. A restyle of any building in reach ends it at once:
// what was kept is no longer as it was. Before the era turns nothing is older than the valley, so
// none can exist.
import { content } from '@qoti/content';
import { MAP_SIZE } from '../../../../constants';
import type { EntityId, Rect } from '../../../../contracts';
import { buildingRect, rectGap2, within } from '../../../../conditions/geo';
import { buildingEra, eraIndex, valleyEra } from '../../../era/api';
import { buildingHasTag, type Detector, param, type SiteCandidate, tagged, tileOf } from '../shared';

const S = MAP_SIZE;

/** Building tags that make a gathering place, and the decor tag that does. */
const GATHERING_BUILDINGS: readonly string[] = ['well', 'square'];
const GATHERING_DECOR = 'fountain';

export const oldTown: Detector = (state, def) => {
  const now = eraIndex(valleyEra(state));
  if (now <= 0) return [];
  const need = param(def, 'buildings', 6);
  const reach = param(def, 'reach', 6);

  // The gathering places: [anchor tile, rect, the building's own id or 0].
  const places: [anchor: number, rect: Rect, self: EntityId][] = [];
  // The buildings that could be members or spoil a site: built, never a defense.
  const older: { id: EntityId; rect: Rect; restyled: boolean }[] = [];
  for (const b of state.buildings) {
    if (b.stage !== 'built') continue;
    const bdef = content.buildingById.get(b.def);
    if (!bdef || bdef.category === 'defense') continue;
    const rect = buildingRect(b, bdef);
    if (GATHERING_BUILDINGS.some((t) => buildingHasTag(b.def, t))) places.push([b.z * S + b.x, rect, b.id]);
    if (b.restyled) older.push({ id: b.id, rect, restyled: true });
    else if (eraIndex(buildingEra(b)) < now) older.push({ id: b.id, rect, restyled: false });
  }
  for (const d of tagged(state, GATHERING_DECOR)) {
    const t = tileOf(d);
    const x = t % S;
    const z = (t - x) / S;
    places.push([t, [x, z, x, z], 0]);
  }
  if (places.length === 0 || older.length < need) return [];

  const out: SiteCandidate[] = [];
  for (const [anchor, rect, self] of places) {
    const members: EntityId[] = [];
    let spoiled = false;
    for (const o of older) {
      if (o.id === self || !within(rectGap2(o.rect, rect), reach)) continue;
      if (o.restyled) {
        spoiled = true;
        break;
      }
      members.push(o.id);
    }
    if (spoiled || members.length < need) continue;
    out.push({ anchor, members, tiles: [] });
  }
  return out;
};
