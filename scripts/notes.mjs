// npm run notes -- '<valley link>': pulls what a valley keeps for its builders (notes to the
// builders, crash reports, frame times from ordinary play, and the Measure this laptop runs) into a
// dated Markdown file under docs/playtests/, with the notes' pictures in shots/notes/ (ignored, out
// of the tree). The link is any seat's: the invite link from the menu (Invite, Copy link) will do,
// or one from the address bar before joining. See docs/ops/notes.md.
//
//   npm run notes -- 'https://city-qoti.example.workers.dev/#v=<id>&s=1&k=<token>'
//   npm run notes -- '<link>' --out docs/playtests/V5-notes.md
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
/** Mirrors FRAME_BUCKETS_MS in packages/protocol/src/reports.ts (kept in step by its test). */
export const FRAME_BUCKETS_MS = [8, 12, 17, 20, 25, 33, 50, 67, 100];

/** The origin, valley id and token in a valley link, or null when it is not one. */
export function parseLink(link) {
  let url;
  try {
    url = new URL(link.trim());
  } catch {
    return null;
  }
  const hash = new URLSearchParams(url.hash.replace(/^#/, ''));
  const valleyId = hash.get('v');
  const token = hash.get('k');
  if (!valleyId || !/^[0-9a-f]{32}$/.test(valleyId) || !token) return null;
  return { origin: url.origin, valleyId, token, seat: Number(hash.get('s') ?? 0) };
}

const pad = (n) => String(n).padStart(2, '0');
const stamp = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const day = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** "under 17 ms" for the bucket holding the q-th share of a state's frames. */
export function quantile(buckets, q) {
  const total = buckets.reduce((a, b) => a + b, 0);
  if (total === 0) return '-';
  let seen = 0;
  for (let i = 0; i < buckets.length; i++) {
    seen += buckets[i];
    if (seen >= q * total) {
      return i < FRAME_BUCKETS_MS.length
        ? `${FRAME_BUCKETS_MS[i]} ms or less`
        : `over ${FRAME_BUCKETS_MS.at(-1)} ms`;
    }
  }
  return `over ${FRAME_BUCKETS_MS.at(-1)} ms`;
}

const count = (n, what) => `${n} ${what}${n === 1 ? '' : 's'}`;
const hashOf = (r) => (r.hash ? `\`${r.hash.h}\` at turn ${r.hash.t}` : 'none yet');
const quote = (text) =>
  String(text)
    .split('\n')
    .map((l) => `> ${l}`)
    .join('\n');

/** The Markdown for one valley's reports and perf runs; pictures are written by the caller. */
export function notesMarkdown({ valleyId, origin, pulled, reports, runs, pictureOf }) {
  const notes = reports.filter((r) => r.kind === 'note');
  const crashes = reports.filter((r) => r.kind === 'crash');
  const frames = reports.filter((r) => r.kind === 'frames');
  const out = [
    `# Notes from valley ${valleyId.slice(0, 6)}`,
    '',
    `Pulled with \`npm run notes\` on ${stamp(pulled)} from ${origin}: ${count(notes.length, 'note')} to the builders, ${count(crashes.length, 'crash report')}, ${count(frames.length, 'frame-time sample')} and ${count(runs.length, 'Measure this laptop run')}. Seat 0 founded the valley; seat 1 joined it. Pictures are in \`shots/notes/\`, out of the tree. To stand where a note was written, open the valley with \`?debug\` and paste its \`__qoti.view\` line in the console.`,
    '',
    `## Notes to the builders (${notes.length})`,
    '',
  ];
  if (!notes.length) out.push('None.', '');
  for (const n of notes) {
    out.push(`### ${stamp(n.created)}, seat ${n.seat}, turn ${n.turn}`, '', quote(n.text), '');
    out.push(`- Build \`${n.build}\`, sim \`${n.simVersion}\`, hash ${hashOf(n)}, tick ${n.tick}`);
    out.push(`- On screen: the ${n.lens ?? 'unknown'} lens, preset ${n.quality}`);
    if (n.camera) out.push(`- Stand there: \`__qoti.view(${JSON.stringify(n.camera)})\``);
    const picture = pictureOf(n);
    out.push(
      picture
        ? `- Picture: \`${picture}\``
        : '- No picture (a solo valley keeps none, or it could not be taken)',
    );
    out.push(`- Browser: ${n.browser}`, '');
  }
  out.push(`## Crash reports (${crashes.length})`, '');
  if (!crashes.length) out.push('None.', '');
  for (const c of crashes) {
    out.push(`### ${stamp(c.created)}, seat ${c.seat}, ${c.where}: ${c.message}`, '');
    out.push(
      `- Build \`${c.build}\`, sim \`${c.simVersion}\`, turn ${c.turn}, tick ${c.tick}, hash ${hashOf(c)}`,
    );
    out.push(`- Browser: ${c.browser}`, '');
    if (c.stack) out.push('```', ...c.stack.split('\n').slice(0, 14), '```', '');
  }
  out.push(`## Frame times from ordinary play (${frames.length})`, '');
  if (!frames.length) out.push('None (Settings, Share frame times, may be off on both laptops).', '');
  else {
    out.push(
      'Each sample is up to five minutes of play on one preset. Median and 95th are the frame-time bucket that holds them (buckets at 8, 12, 17, 20, 25, 33, 50, 67 and 100 ms).',
      '',
      '| When | Seat | Machine | Preset | Seconds | Moving: frames, median, 95th | Still: frames, median, 95th | Idle: frames, median, 95th |',
      '|---|---|---|---|---|---|---|---|',
    );
    for (const f of frames) {
      const machine = `${f.gpu ?? 'GPU unknown'}, ${f.screen[0]}x${f.screen[1]} at ${f.pixelRatio}x, build \`${f.build}\``;
      const cell = (s) =>
        s.frames ? `${s.frames}, ${quantile(s.buckets, 0.5)}, ${quantile(s.buckets, 0.95)}` : '-';
      out.push(
        `| ${stamp(f.created)} | ${f.seat} | ${machine} | ${f.quality} | ${f.seconds} | ${cell(f.states.moving)} | ${cell(f.states.still)} | ${cell(f.states.idle)} |`,
      );
    }
    out.push('');
  }
  out.push(`## Measure this laptop (${runs.length})`, '');
  if (!runs.length) out.push('None.', '');
  for (const r of runs) {
    const m = r.machine;
    out.push(
      `### ${stamp(r.created)}, seat ${r.seat}`,
      '',
      `${m.gpu ?? 'GPU unknown'}, ${m.screen[0]}x${m.screen[1]} at ${m.pixelRatio}x, build \`${m.build}\`; ${m.browser}`,
      '',
      r.table,
      '',
    );
  }
  return out.join('\n');
}

async function getJson(url, token) {
  const res = await fetch(url, { headers: { authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return res.json();
}

async function main(argv) {
  const link = argv.find((a) => !a.startsWith('--'));
  const outAt = argv.indexOf('--out');
  const target = link ? parseLink(link) : null;
  if (!target) {
    console.error("usage: npm run notes -- '<valley link with #v=...&k=...>' [--out <file.md>]");
    return 2;
  }
  const base = `${target.origin}/api/valleys/${target.valleyId}`;
  const [{ reports }, { runs }] = await Promise.all([
    getJson(`${base}/reports`, target.token),
    getJson(`${base}/perf`, target.token).catch(() => ({ runs: [] })),
  ]);
  const pulled = Date.now();
  const id6 = target.valleyId.slice(0, 6);
  const pictures = join(ROOT, 'shots', 'notes');
  const pictureOf = (n) => {
    const m = /^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(n.picture ?? '');
    if (!m) return null;
    mkdirSync(pictures, { recursive: true });
    const file = join(pictures, `${id6}-${n.created}-seat${n.seat}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`);
    writeFileSync(file, Buffer.from(m[2], 'base64'));
    return relative(ROOT, file);
  };
  const md = notesMarkdown({
    valleyId: target.valleyId,
    origin: target.origin,
    pulled,
    reports,
    runs,
    pictureOf,
  });
  // npm runs scripts from the repository root; a relative --out is the caller's.
  let file = outAt >= 0 ? resolve(process.env.INIT_CWD ?? process.cwd(), argv[outAt + 1]) : null;
  if (!file) {
    const stem = join(ROOT, 'docs', 'playtests', `notes-${day(new Date(pulled))}-${id6}`);
    file = `${stem}.md`;
    for (let i = 2; existsSync(file); i++) file = `${stem}-${i}.md`;
  }
  writeFileSync(file, md);
  console.log(`Wrote ${relative(ROOT, file)}: ${reports.length} reports, ${runs.length} perf runs.`);
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (err) => {
      console.error(err instanceof Error ? err.message : err);
      process.exit(1);
    },
  );
}
