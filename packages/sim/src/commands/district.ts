// Districts (docs/spec/13-ledger.md, Districts; docs/build/i4-wave-notes.md, Rulings 26 to 31): paint
// tiles into a district, set its policy and style, rename it, remove it. The handlers validate and
// store; the systems that read a district's policy and style act on them.
import { content } from '@qoti/content';
import { MAP_SIZE } from '../constants';
import { tilesRect } from '../map/layers';
import type { DistrictRow, SeatId, WorldState } from '../contracts';
import { isInt } from '../rules/geometry';
import { cleanName } from '../state/evenings';
import { isStandard } from '../state/hamlet';
import { rankAtLeast } from '../state/village';
import { districtName } from '../systems/districts/api';
import { districtRect, districtsChanged } from '../systems/districts/changed';
import { eraOpen } from '../systems/era/api';
import { balancesView } from '../view/balances';
import { districtViews } from '../view/districts';
import { checkTiles, tilesChangedFor } from './util';
import type { HandlerFor } from './util';

/** Districts exist from Town rank; a sandbox valley has no ranks and draws them freely. */
const locked = (state: WorldState): boolean => isStandard(state) && !rankAtLeast(state, 'town');

const rowOf = (state: WorldState, id: unknown): DistrictRow | undefined =>
  isInt(id) ? state.districts.list.find((d) => d.id === id) : undefined;

/** The lowest id from 1 to the max that no district uses. */
function lowestFreeId(state: WorldState): number {
  for (let id = 1; id <= content.districts.max; id++) {
    if (!state.districts.list.some((d) => d.id === id)) return id;
  }
  return 0;
}

export const paint: HandlerFor<'district.paint'> = {
  type: 'district.paint',
  validate(state, _seat, cmd) {
    if (locked(state)) return 'LOCKED';
    if (!isInt(cmd.id) || cmd.id < 0 || cmd.id > content.districts.max) return 'INVALID';
    const bad = checkTiles(cmd.tiles);
    if (bad) return bad;
    if (cmd.id !== 0 && !rowOf(state, cmd.id) && cmd.id !== lowestFreeId(state)) return 'INVALID';
    return null;
  },
  apply(state, seat: SeatId, cmd, ctx) {
    if (cmd.id !== 0 && !rowOf(state, cmd.id)) {
      state.districts.list.push({ id: cmd.id, name: '', drawnBy: seat, policy: null, style: null });
      state.districts.list.sort((a, b) => a.id - b.id);
    }
    const layer = state.map.district;
    for (const [x, z] of cmd.tiles) layer[z * MAP_SIZE + x] = cmd.id;
    // Named from what stands on its tiles, and again as it is drawn further, until a seat names it.
    const row = rowOf(state, cmd.id);
    if (row && row.renamedBy === undefined) row.name = districtName(state, cmd.id);
    tilesChangedFor(ctx, cmd.tiles, ['district']);
    districtsChanged(state, ctx, tilesRect(cmd.tiles));
    ctx.events.push({ e: 'districts.updated', d: districtViews(state) });
  },
};

export const setPolicy: HandlerFor<'district.setPolicy'> = {
  type: 'district.setPolicy',
  validate(state, _seat, cmd) {
    if (locked(state)) return 'LOCKED';
    if (!rowOf(state, cmd.id)) return isInt(cmd.id) ? 'NOT_FOUND' : 'INVALID';
    if (cmd.policy === null) return null;
    return typeof cmd.policy === 'string' && content.districtPolicyById.has(cmd.policy) ? null : 'INVALID';
  },
  apply(state, _seat, cmd, ctx) {
    const row = rowOf(state, cmd.id)!;
    const was = row.policy;
    row.policy = cmd.policy;
    districtsChanged(state, ctx, districtRect(state, cmd.id), was);
    ctx.events.push({ e: 'districts.updated', d: districtViews(state) });
  },
};

export const setStyle: HandlerFor<'district.setStyle'> = {
  type: 'district.setStyle',
  validate(state, _seat, cmd) {
    if (locked(state)) return 'LOCKED';
    if (!rowOf(state, cmd.id)) return isInt(cmd.id) ? 'NOT_FOUND' : 'INVALID';
    if (cmd.restyle !== undefined && typeof cmd.restyle !== 'boolean') return 'INVALID';
    if (cmd.style === null) return cmd.restyle ? 'INVALID' : null;
    if (typeof cmd.style !== 'string') return 'INVALID';
    const def = content.styleById.get(cmd.style);
    if (!def) return 'INVALID';
    return eraOpen(state, [def.era ?? 'old']) ? null : 'LOCKED';
  },
  apply(state, _seat, cmd, ctx) {
    const row = rowOf(state, cmd.id)!;
    row.style = cmd.style;
    // Jobs already paid for go on under the new style; calling the restyle off drops them.
    const jobs = row.restyle?.jobs;
    if (cmd.restyle && cmd.style !== null)
      row.restyle = { style: cmd.style, startedTick: state.tick, ...(jobs && { jobs }) };
    else delete row.restyle;
    ctx.events.push({ e: 'districts.updated', d: districtViews(state) });
  },
};

export const rename: HandlerFor<'district.rename'> = {
  type: 'district.rename',
  validate(state, _seat, cmd) {
    if (locked(state)) return 'LOCKED';
    if (!rowOf(state, cmd.id)) return isInt(cmd.id) ? 'NOT_FOUND' : 'INVALID';
    if (typeof cmd.name !== 'string') return 'INVALID';
    if (cmd.name === '') return null;
    const name = cleanName(cmd.name);
    return name === null || name === '' ? 'INVALID' : null;
  },
  apply(state, seat: SeatId, cmd, ctx) {
    const row = rowOf(state, cmd.id)!;
    if (cmd.name === '') {
      // '' brings back the generated name, which follows the district again as it is drawn.
      row.name = districtName(state, row.id);
      delete row.renamedBy;
    } else {
      row.name = cleanName(cmd.name)!;
      row.renamedBy = seat;
    }
    ctx.events.push({ e: 'districts.updated', d: districtViews(state) });
  },
};

export const remove: HandlerFor<'district.remove'> = {
  type: 'district.remove',
  validate(state, _seat, cmd) {
    if (locked(state)) return 'LOCKED';
    if (!rowOf(state, cmd.id)) return isInt(cmd.id) ? 'NOT_FOUND' : 'INVALID';
    return null;
  },
  apply(state, _seat, cmd, ctx) {
    const layer = state.map.district;
    const cleared: [number, number][] = [];
    for (let i = 0; i < layer.length; i++) {
      if (layer[i] === cmd.id) {
        layer[i] = 0;
        cleared.push([i % MAP_SIZE, Math.floor(i / MAP_SIZE)]);
      }
    }
    tilesChangedFor(ctx, cleared, ['district']);
    const was = rowOf(state, cmd.id)!.policy;
    state.districts.list = state.districts.list.filter((d) => d.id !== cmd.id);
    districtsChanged(state, ctx, tilesRect(cleared), was);
    const planned = state.seasonPlan.buildFirst === `district:${cmd.id}`;
    if (planned) state.seasonPlan.buildFirst = null;
    ctx.events.push({ e: 'districts.updated', d: districtViews(state) });
    if (planned) ctx.events.push({ e: 'balances.updated', b: balancesView(state) });
  },
};
