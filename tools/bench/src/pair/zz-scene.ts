// Temporary: the table's bench scenes by themselves, on a quiet machine.
import { calibrationLine } from '../budget';
import { TABLE_SCENES } from '../table.bench';

console.log(calibrationLine());
for (const id of process.argv.slice(2)) {
  const t0 = performance.now();
  const r = TABLE_SCENES.find((s) => s.id === id)!.run();
  for (const l of r.lines) console.log(`SCENE ${l}`);
  console.log(`SCENE (${Math.round((performance.now() - t0) / 1000)} s) over: ${r.failures.join('; ')}`);
}
