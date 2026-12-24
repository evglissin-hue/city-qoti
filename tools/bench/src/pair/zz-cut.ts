// Temporary: who shut a door. Plays a run with its commands kept, and prints the ground and the hands near each flag.
/* eslint-disable */
// @ts-nocheck
import { DAYS_PER_SEASON, serialize, TICKS_PER_DAY } from '@qoti/sim';
import { writeFileSync } from 'node:fs';
import { autoplay } from '../autoplay';
import { Pair } from './index';
import { setNumbers } from './numbers';
import { decorClosed, doorFront } from '../../../../packages/sim/src/rules/reach';
const [seed, days, company, out] = process.argv.slice(2);
setNumbers(process.env.PAIR_SET ?? '');
const record = [];
const S = 256;
const r = autoplay(seed, Number(days), {
  village: true,
  together: true,
  record,
  ...(company !== 'none' && { pair: new Pair(company) }),
});
const w = r.hamlet.world;
if (out) writeFileSync(out, serialize(w));
const size = Math.round(Math.sqrt(w.map.height.length));
for (const i of r.health.filter((x: any) => /cut-off|unreachable/.test(x.kind))) {
  console.log(i.kind, i.text);
  const id = Number(/#(\d+)/.exec(i.text)?.[1] ?? 0);
  const b = w.buildings.find((x: any) => x.id === id);
  let front = -1;
  if (b) front = doorFront(b);
  else {
    const m = /seats:(\d+)/.exec(i.text);
    const d = m && w.decor.find((x: any) => x.id === Number(m[1]));
    if (d) front = Math.floor(d.fz / 256) * size + Math.floor(d.fx / 256);
  }
  if (front < 0) {
    console.log('  gone since');
    continue;
  }
  const [fx, fz] = [front % size, Math.floor(front / size)];
  const closed = decorClosed(w.decor);
  console.log('  front', fx, fz, b ? `${b.def} at ${b.x},${b.z} rot ${b.rot}` : '');
  for (let z = fz - 5; z <= fz + 5; z++) {
    let line = '   ';
    for (let x = fx - 8; x <= fx + 8; x++) {
      const t = z * size + x;
      line +=
        t === front
          ? '@'
          : w.map.occupant[t]
            ? '#'
            : closed.has(t)
              ? 'x'
              : w.map.water[t]
                ? '~'
                : w.map.road[t]
                  ? '='
                  : w.decor.some((d: any) => Math.floor(d.fx / 256) === x && Math.floor(d.fz / 256) === z)
                    ? 'd'
                    : w.map.tree[t]
                      ? 't'
                      : '.';
    }
    console.log(line);
  }
  const near = (x: number, z: number) => Math.abs(x - fx) <= 3 && Math.abs(z - fz) <= 3;
  for (const t of record)
    for (const c of t.cmds as any[]) {
      const cmd = c.cmd;
      const s = JSON.stringify(cmd);
      const spots: [number, number][] = [];
      if (cmd.x !== undefined && cmd.z !== undefined) spots.push([cmd.x, cmd.z]);
      if (cmd.fx !== undefined) spots.push([Math.floor(cmd.fx / 256), Math.floor(cmd.fz / 256)]);
      for (const q of cmd.tiles ?? []) if (Array.isArray(q)) spots.push(q as any);
      if (spots.some(([x, z]) => near(x, z))) console.log('   turn', t.t, 'seat', c.seat, s.slice(0, 160));
    }
}
console.log('last turn', w.lastTurn, 'day', Math.floor((w.tick + 1200) / TICKS_PER_DAY));
