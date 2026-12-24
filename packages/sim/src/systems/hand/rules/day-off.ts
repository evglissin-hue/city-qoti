// A Day Off in the Middle: one day with nobody at work from breakfast on (put off a day if it is a wet one),
// and a picnic, a tea and an evening to be made of it.
import type { WorldState } from '../../../contracts';
import { content } from '@qoti/content';
import { eveningIsOn, seasonNow, seasonOn } from '../measure';
import { dayText } from '../words';
import type { CardRule } from './rule';

/** `data`: the day index of it, then the picnic, the tea and the evening, 0 or 1 each. */
const DAY = 0;
const PICNIC = 1;
const TEA = 2;
const OUT = 3;
/** The hour it is decided whether today is the day. */
const DECIDED = 6;
const WET = ['rain', 'storm', 'snow'];

/** The day of the season it is meant for: the middle one, a day earlier in the County Show's season. */
function meant(season: number, n: Readonly<Record<string, number>>): number {
  return content.show && season === content.show.season ? n.summerDay! : n.day!;
}

function held(state: WorldState, kind: string, today: number): boolean {
  return state.gatherings.list.some(
    (g) => g.kind === kind && g.day === today && (g.stage === 'on' || (g.stage === 'over' && !g.off)),
  );
}

export const dayOff: CardRule = {
  ask(state, def) {
    const { today, day, season } = seasonNow(state);
    return { target: def.n.parts!, data: [today + Math.max(1, meant(season, def.n) - day), 0, 0, 0] };
  },
  begin(state, _ctx, u, def) {
    const { today, day, season } = seasonNow(state);
    u.data[DAY] = today + Math.max(1, meant(season, def.n) - day);
  },
  hour(state, _ctx, u, def, hour) {
    const { today } = seasonNow(state);
    if (today !== u.data[DAY]) return;
    // A wet day is no day for it: tomorrow, unless that is too near the festival.
    const last = seasonOn(today).day >= def.n.last!;
    if (hour === DECIDED && !last && WET.includes(state.weather.today)) {
      u.data[DAY] = today + 1;
      return;
    }
    if (held(state, 'picnic', today)) u.data[PICNIC] = 1;
    if (held(state, 'tea', today)) u.data[TEA] = 1;
    const t = state.evenings.tonight;
    if (eveningIsOn(state) && t.grownups > 0 && t.out * 100 >= def.n.out! * t.grownups) u.data[OUT] = 1;
  },
  count: (_state, u) => u.data[PICNIC]! + u.data[TEA]! + u.data[OUT]!,
  bends: (state, u, def) => (seasonNow(state).today === u.data[DAY] ? [{ key: 'mood', n: def.n.mood! }] : []),
  terms: (state, u) => (seasonNow(state).today === u.data[DAY] ? ['day-off'] : []),
  words: (_state, u) => [['day', dayText(u.data[DAY]!)]],
  hearts(state) {
    return state.residents
      .filter((r) => r.bond < 5 && r.stage !== 'child')
      .sort((a, b) => a.bond - b.bond || a.id - b.id)
      .map((r) => r.id);
  },
};
