import { kitById } from './src/kits/index.ts';
let last = 0;
(globalThis as any).dbg = (l: string, n: number) => { console.log(l.padEnd(14), n - last); last = n; };
const g = kitById.get('town-hall')!.build({ size: [4,4], entrance: [2,3], seed: 1 } as any);
console.log('total', g.getAttribute('position').count/3);
