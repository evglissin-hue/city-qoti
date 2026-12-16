// The shelter system (P12F): on the hour, tells the clients when the bank's shelter moved
// (`shelter.updated`, for the Floodplain overlay) and, while a flood is coming, when the buildings it
// would reach changed (a fresh `weather.updated`, so the alert names the ones still exposed). It
// changes no state: the shelter is derived (./shelter.ts), and what it last sent is kept per state
// outside the save (a seat that joins later gets the whole reading in its world view, then the same
// changes). Returns at once in sandbox valleys.
import { TICKS_PER_HOUR } from '../../constants';
import type { System, WorldState } from '../../contracts';
import { isStandard } from '../../state/hamlet';
import { floodExposed, shelterView } from '../../view/bank';
import { weatherView } from '../../view/seasons';
import { tickOfDay } from '../economy/time';

interface Sent {
  shelter: string;
  exposed: string;
}

const sent = new WeakMap<WorldState, Sent>();

/** The ids a coming flood would reach, as one key ('' with no flood coming). */
function exposedKey(state: WorldState): string {
  const parts: string[] = [];
  for (const v of state.weather.events) {
    if (v.event !== 'flood' || v.start <= state.tick || v.forecastTick > state.tick) continue;
    parts.push(
      `${v.id}:${floodExposed(state, v)
        .map((e) => `${e.id}/${e.shelter}`)
        .join(',')}`,
    );
  }
  return parts.join(';');
}

export const shelter: System = {
  id: 'shelter',
  // After the weather (14), so the hour the forecast comes in is already in the weather view.
  order: 15,
  tick(state, ctx) {
    if (!isStandard(state) || tickOfDay(state.tick) % TICKS_PER_HOUR !== 0) return;
    const view = shelterView(state);
    const key = view.chunks.map(([c, s]) => `${c}:${s}`).join(',');
    const exposed = exposedKey(state);
    const last = sent.get(state);
    sent.set(state, { shelter: key, exposed });
    if (!last || last.shelter !== key) ctx.events.push({ e: 'shelter.updated', s: view });
    if (last ? last.exposed !== exposed : exposed !== '')
      ctx.events.push({ e: 'weather.updated', w: weatherView(state) });
  },
};
