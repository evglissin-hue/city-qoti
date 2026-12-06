// Fails when a tracked text file still holds a merge's conflict markers. Prettier passes them in
// Markdown, so one in CHANGELOG.md once rode a track's merge into the integration branch.
import { execFileSync } from 'node:child_process';

let found = '';
try {
  found = execFileSync('git', ['grep', '-nIE', '^(<{7}|>{7})( |$)'], { encoding: 'utf8' });
} catch (e) {
  // git grep exits with 1 when nothing matches.
  if (e.status !== 1) throw e;
}
if (found.trim()) {
  console.error(`Conflict markers left from a merge:\n${found}`);
  process.exit(1);
}
