// Scratch: what contracts and Port Amberly add to a scripted Town's year (I4D's money report).
import { readFileSync } from 'node:fs';
import { content } from '@qoti/content';
const R = '/home/user/city-qoti/packages/sim';
const { TICKS_PER_DAY, DAYS_PER_YEAR, LEDGER_CATEGORIES, PENNIES_PER_COIN } = await import(`${R}/src/constants.ts`);
const { base64ToBytes } = await import(`${R}/src/state/base64.ts`);
const { deserialize } = await import(`${R}/src/state/serialize.ts`);
const { advanceTo, createTickCtx } = await import(`${R}/src/turn.ts`);
const { loansOwed } = await import(`${R}/src/view/village.ts`);
const helpers = await import(`${R}/test/helpers.ts`);
const { placeAnywhere } = await import(`${R}/test/agreements/helpers.ts`);

type Variant = 'village' | 'port' | 'contracts';
function load(file: string) {
  const save = JSON.parse(readFileSync(`${R}/test/golden/${file}`, 'utf8')).save;
  const s = deserialize(base64ToBytes(save));
  s.time.connected = [0, 1];
  return s;
}
const idx = (id: string) => LEDGER_CATEGORIES.findIndex((c: { id: string }) => c.id === id);
function measure(file: string, v: Variant) {
  const s = load(file);
  if (v !== 'village') s.charter.rank = 'town';
  if (v === 'contracts') placeAnywhere(s, 'post-office');
  const money = LEDGER_CATEGORIES.map(() => 0);
  let port = { units: 0, pennies: 0, bought: 0, boughtPennies: 0 };
  let lastLog = s.tick;
  const ctx = createTickCtx(s);
  const target = s.tick + DAYS_PER_YEAR * TICKS_PER_DAY;
  let next = s.tick + TICKS_PER_DAY;
  let accepted = 0;
  const contractGoods: string[] = [];
  while (s.tick < target) {
    advanceTo(s, s.lastTurn + 1, ctx);
    if (s.tick >= next) {
      next += TICKS_PER_DAY;
      for (let i = 0; i < money.length; i++) money[i] += s.economy.yesterday.money[i] ?? 0;
      for (const l of s.trade.log) {
        if (l.tick <= lastLog || l.neighbor !== 'port-amberly') continue;
        if (l.qty < 0) { port.units -= l.qty; port.pennies += l.pennies; } else { port.bought += l.qty; port.boughtPennies -= l.pennies; }
      }
      lastLog = s.trade.log.length ? s.trade.log[s.trade.log.length - 1].tick : lastLog;
      for (const a of s.agreements.list) if (a.status === 'offered') {
        helpers.run(s, { t: 'agreement.accept', id: a.id });
        if (a.status === 'accepted') { accepted++; contractGoods.push(`${content.goods[a.good].id}x${a.amount}@${a.price}/${a.neighbor}`); }
      }
    }
  }
  const res = s.residents.length;
  const c = (p: number) => (p / PENNIES_PER_COIN).toFixed(0);
  return {
    v, res,
    exports: c(money[idx('exports')]), imports: c(money[idx('imports')]), forfeits: c(money[idx('forfeits')]),
    treasury: c(s.economy.treasury), owedPerRes: (loansOwed(s) / PENNIES_PER_COIN / res).toFixed(1),
    renown: s.renown.points,
    port: `${port.units}u/${c(port.pennies)}c out, ${port.bought}u/${c(port.boughtPennies)}c in`,
    offers: s.agreements.next - 1, accepted, kept: s.agreements.kept, short: s.agreements.short,
    goods: contractGoods.join(' '),
  };
}
for (const file of ['v8-willow-day70.json', 'v9-ember-day84.json']) {
  for (const v of ['village', 'port', 'contracts'] as Variant[]) {
    console.log(file, JSON.stringify(measure(file, v)));
  }
}
