import { it } from 'vitest';
import { withoutSystems } from '../../src/systems';
import { createTickCtx, runTick } from '../../src/turn';
import { DAYS_PER_SEASON } from '../../src/constants';
import { pickEvening, SOLO, stock, tickOf, town, TOWN_NAMES } from './kit';
const fs = (globalThis as any).process.getBuiltinModule('fs');
const say = (...x: unknown[]) => fs.appendFileSync('/tmp/riddlecost/drift.txt', x.join(' ') + '\n');
it('drifts', { timeout: 1_400_000 }, () => {
  for (const name of TOWN_NAMES) {
    const run = () => {
      const s = town(name, SOLO); stock(s);
      s.time.connected = [];
      const day = pickEvening(s); s.tick = tickOf(day, 20);
      const ctx = createTickCtx(s);
      const rows: string[] = [];
      for (let d = 1; d <= DAYS_PER_SEASON + 1; d++) {
        while (s.tick < tickOf(day + d, 12)) { runTick(s, ctx); ctx.events.length = 0; }
        const mood = s.residents.reduce((n, r) => n + r.mood, 0) / s.residents.length;
        rows.push(`${d}: ${s.residents.length} folk, ${(s.economy.treasury / 100).toFixed(1)} coins, mood ${mood.toFixed(2)}`);
      }
      const r = s.riddle.past.at(-1) ?? s.riddle.now;
      return { rows, riddle: r ? `${r.id} ${(s.riddle.now?.stage)} nights ${s.riddle.now?.been.filter((b) => b.did >= 0).length}` : 'none' };
    };
    const on = run(); const off = withoutSystems(['riddle'], run);
    say(name, on.riddle, '|', off.riddle);
    on.rows.forEach((r, i) => say('  ', r, '|', off.rows[i]));
  }
});
