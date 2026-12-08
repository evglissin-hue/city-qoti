// P7 chair (the master's; a script, not a spec): three live checks the tracks could not make in
// their own runs, on the grown fixture with the sound on.
//   QOTI_CLIENT_PORT=5291 QOTI_RELAY_PORT=8891 npm run dev
//   QOTI_CLIENT_PORT=5291 node apps/client/e2e/p7-chair.mjs [finish|door|busker|lane ...]
// finish: the village sign's last work day under way (`?project=sign:work2`, noon), the sim at 3x to
//   16:00. When the project is done the `project` stinger plays from its recording, and the finish
//   card opens as its last chord lands (P7B's cardWait: the stinger's seconds less 2, at most 10).
// door: a walk begun with a grown-up who has gone in for the night. The camera waits at the door, and
//   after 4 s of frame time (DOOR_WAIT) the strip offers someone who is out.
// busker: the market's player out (the plan pinned at 10:30), the sim paused at noon on a fine day
//   (the grown fixture opens at 23:00, so this one starts as finish does), the listener 12 tiles off
//   until the band's piece ends; in the gap, the busker heard at 6, 12, 18 and 30.
// lane: P7F's frame cost, walking against following (Medium): the sim run from noon to dusk and
//   paused, the same grown-ups out on their way, each walked with and then followed, five samples of
//   draws and triangles a camera (`__qoti.stats()`), the medians printed as a table.
// Prints a log; QOTI_SHOTS=1 also writes 1366 x 768 JPEGs to docs/build/screenshots/p7-chair-*.jpg.
import { chromium } from '@playwright/test';

const base = `http://localhost:${process.env.QOTI_CLIENT_PORT ?? 5291}`;
const which = process.argv.slice(2);
const want = (name) => which.length === 0 || which.includes(name);
const shots = process.env.QOTI_SHOTS === '1';
const browser = await chromium.launch({
  executablePath:
    process.env.QOTI_CHROMIUM ??
    '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell',
  args: [
    '--no-sandbox',
    '--enable-unsafe-swiftshader',
    '--use-angle=swiftshader',
    '--ignore-gpu-blocklist',
    '--autoplay-policy=no-user-gesture-required',
    '--disable-dev-shm-usage',
  ],
});

const t0 = Date.now();
const secs = () => ((Date.now() - t0) / 1000).toFixed(1).padStart(6);
const log = (...a) => console.log(secs(), ...a);

/** Closes whatever card or letter is up (the finish card's Later among them). */
async function dismiss(page) {
  for (const label of ['Done', 'Close', 'Later', 'Thank you', 'Back to it']) {
    const b = page.getByRole('button', { name: label, exact: true });
    if (await b.count())
      await b
        .first()
        .click()
        .catch(() => {});
  }
}

async function open(query, sound = true, quality = 'low') {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => log('pageerror:', e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') log('console:', m.text().slice(0, 200));
  });
  await page.route('**/api/**', (r) => r.abort());
  await page.goto(
    `${base}/?debug&fixture=grown&clean&noguide&quality=${quality}&weather=clear${sound ? '&audio' : ''}${query}`,
  );
  await page.waitForFunction(() => window.__qoti?.status() === 'live', null, { timeout: 480000 });
  await dismiss(page);
  if (sound) {
    await page.mouse.click(683, 384);
    await page.waitForFunction(() => window.__qoti.audio.state() === 'running', null, { timeout: 30000 });
  }
  return page;
}

const clockOf = (page) =>
  page.evaluate(() => {
    const c = window.__qoti.clock();
    const at = `${String(c.hour).padStart(2, '0')}:${String(c.minute).padStart(2, '0')}`;
    return { hour: c.hour, day: c.day, at };
  });

const brief = (p) =>
  p
    ? [
        `track=${p.track ?? '-'}${p.recorded ? '(rec)' : ''}`,
        `stinger=${p.stinger ?? '-'}`,
        `live=${p.live ?? '-'}`,
        `ducks=${p.ducks.join('+') || '-'}`,
        `musicians=${p.musicians.map((m) => `${m.track}@${m.gain.toFixed(2)}`).join(',') || '-'}`,
        `spots=${p.spots.map((s) => s.sound).join(',') || '-'}`,
      ].join(' ')
    : 'no engine';

if (want('finish')) {
  log('finish: the village sign, last work day');
  const page = await open('&project=sign:work2');
  await page.waitForTimeout(4000);
  log('at', (await clockOf(page)).at, brief(await page.evaluate(() => window.__qoti.audio.playing())));
  await page.evaluate(() => window.__qoti.submit({ t: 'time.setSpeed', speed: 3 }));
  let doneAt = null;
  let stingerAt = null;
  let cardAt = null;
  const doneBefore = await page.evaluate(() => window.__qoti.mirror().projectsDone.value.length);
  for (let i = 0; i < 1800 && cardAt === null; i++) {
    const s = await page.evaluate(() => ({
      done: window.__qoti.mirror().projectsDone.value.length,
      card: window.__qoti.ui()?.projectCard.value != null,
      p: window.__qoti.audio.playing(),
    }));
    const now = Date.now();
    if (doneAt === null && s.done > doneBefore) {
      doneAt = now;
      log('project done at', (await clockOf(page)).at, brief(s.p));
    }
    if (stingerAt === null && s.p?.stinger) {
      stingerAt = now;
      log('stinger playing:', brief(s.p));
    }
    if (s.card) {
      cardAt = now;
      log('card open:', brief(s.p));
    }
    if (i % 40 === 0 && doneAt === null) log('waiting', (await clockOf(page)).at);
    await page.waitForTimeout(100);
  }
  if (doneAt && cardAt)
    log(`the card opened ${((cardAt - doneAt) / 1000).toFixed(1)} s after the project was done`);
  else log('no finish seen', { doneAt, stingerAt, cardAt });
  const card = await page.evaluate(
    () => document.querySelector('[data-testid="project-done"]')?.textContent ?? null,
  );
  log('card text:', card);
  if (shots) await page.screenshot({ path: 'docs/build/screenshots/p7-chair-finish-card.jpg', quality: 82 });
  await page.close();
}

if (want('door')) {
  log('door: a walk with someone who has gone in');
  const page = await open('', false);
  await page.evaluate(() => window.__qoti.submit({ t: 'time.setSpeed', speed: 3 }));
  for (let i = 0; i < 600; i++) {
    const c = await clockOf(page);
    if (c.hour >= 22 || c.hour < 4) break;
    if (i % 20 === 0) log('waiting for the night', c.at);
    await page.waitForTimeout(500);
  }
  await page.evaluate(() => window.__qoti.submit({ t: 'time.setSpeed', speed: 0 }));
  log('paused at', (await clockOf(page)).at);
  const adults = await page.evaluate(() => {
    const q = window.__qoti;
    const m = q.mirror();
    return q.residentIds().filter((r) => ['adult', 'elder'].includes(m.residents.get(r)?.stage));
  });
  let found = null;
  for (const id of adults.slice(0, 30)) {
    await page.evaluate((r) => window.__qoti.select({ kind: 'resident', id: r }), id);
    const walk = page.getByTestId('walk');
    if (!(await walk.count())) continue;
    await walk.click();
    await page.waitForTimeout(1500);
    const phase = await page.evaluate(() => window.__qotiWalk?.walking()?.phase ?? null);
    if (phase === 'door') {
      found = id;
      break;
    }
    await page.evaluate(() => window.__qotiWalk?.stop());
    await page.waitForTimeout(300);
  }
  if (found === null) log('nobody indoors among the first 30');
  else {
    const started = Date.now();
    log('walking with', found, 'indoors');
    let offered = null;
    for (let i = 0; i < 360 && offered === null; i++) {
      const s = await page.evaluate(() => {
        const w = window.__qotiWalk.walking();
        const st = window.__qotiWalk.state();
        return { inPhase: w?.inPhase ?? null, phase: w?.phase ?? null, offer: st?.offer ?? null };
      });
      if (s.offer !== null) offered = s;
      else if (i % 20 === 0) log('at the door', s);
      await page.waitForTimeout(500);
    }
    const strip = await page.evaluate(
      () => document.querySelector('[data-testid="walk-strip"]')?.textContent ?? null,
    );
    log(
      offered ? `offered after ${((Date.now() - started) / 1000).toFixed(1)} s real` : 'no offer seen',
      offered,
      'strip:',
      strip,
    );
    if (shots) await page.screenshot({ path: 'docs/build/screenshots/p7-chair-door-offer.jpg', quality: 82 });
  }
  await page.close();
}

if (want('busker')) {
  log('busker: the market player from afar, on a fine day');
  const page = await open('&project=sign:work2');
  await page.evaluate(() => {
    window.__qoti.submit({ t: 'time.setSpeed', speed: 0 });
    window.__qoti.musiciansHour(10.5);
  });
  await page.waitForTimeout(1500);
  const out = await page.evaluate(() => window.__qoti.musicians());
  log('out:', JSON.stringify(out));
  const busker = out.find((m) => m.place === 'market') ?? out.find((m) => m.place !== 'street');
  if (!busker) log('no busker out');
  else {
    // Their card says what anyone can see (the sim has them at home).
    await page.evaluate((id) => window.__qoti.select({ kind: 'resident', id }), busker.who[0]);
    const card = page.getByTestId('resident-inspector').locator('.chip-row').first();
    log('card:', (await card.innerText({ timeout: 5000 }).catch(() => '(no card)')).replace(/\s+/g, ' '));
    await page.evaluate(() => window.__qoti.select(null));
    const at = (d) =>
      page.evaluate(
        ([x, z, d]) => {
          const r = window.__qoti.renderer();
          r.rig.focus(x + d, z, 14, 0.75);
          r.rig.snap();
        },
        [busker.x, busker.z, d],
      );
    await at(12);
    let gapFrom = null;
    let heard = null;
    for (let i = 0; i < 400 && heard === null; i++) {
      const p = await page.evaluate(() => window.__qoti.audio.playing());
      if (!p.track && !p.live) gapFrom ??= Date.now();
      else gapFrom = null;
      if (p.musicians.length) heard = p;
      if (i % 10 === 0 || p.musicians.length) log('12 tiles:', brief(p));
      await page.waitForTimeout(1000);
    }
    if (heard) {
      for (const d of [6, 18, 30]) {
        await at(d);
        await page.waitForTimeout(3000);
        log(`${d} tiles:`, brief(await page.evaluate(() => window.__qoti.audio.playing())));
      }
    } else log('no gap long enough in the run');
  }
  await page.close();
}

if (want('lane')) {
  log('lane: walking against following, the same villagers at dusk (Medium)');
  // The grown fixture opens at 23:00 and a starved page runs a game hour in about 50 s at 3x, so the
  // sign's last work day (P7I's spec) starts the valley at noon instead, seven hours before dusk.
  const page = await open('&fixedres&project=sign:work2', false, 'medium');
  await page.evaluate(() => window.__qoti.submit({ t: 'time.setSpeed', speed: 3 }));
  for (let i = 0; i < 600; i++) {
    const c = await clockOf(page);
    if (c.hour >= 19 && c.hour < 21) break;
    if (i % 20 === 0) log('waiting for the evening', c.at);
    await page.waitForTimeout(500);
  }
  await page.evaluate(() => window.__qoti.submit({ t: 'time.setSpeed', speed: 0 }));
  log('paused at', (await clockOf(page)).at);
  // The sign was finished at 16:00 on the way, and its card waits for a click.
  await dismiss(page);
  const adults = await page.evaluate(() => {
    const q = window.__qoti;
    const m = q.mirror();
    return q.residentIds().filter((r) => ['adult', 'elder'].includes(m.residents.get(r)?.stage));
  });
  const settle = async (near) => {
    let last = -1;
    for (let i = 0; i < 60; i++) {
      await page.waitForTimeout(1000);
      const d = await page.evaluate(() => window.__qoti.renderer().rig.look.distance);
      if (d < near && Math.abs(d - last) < 0.05) return d;
      last = d;
    }
    return last;
  };
  const sample = async () => {
    const draws = [];
    const tris = [];
    for (let i = 0; i < 5; i++) {
      await page.waitForTimeout(1500);
      const st = await page.evaluate(() => window.__qoti.stats());
      draws.push(st.drawCalls);
      tris.push(st.triangles);
    }
    const mid = (a) => [...a].sort((x, y) => x - y)[2];
    return { draws: mid(draws), tris: mid(tris), range: `${Math.min(...draws)} to ${Math.max(...draws)}` };
  };
  const rows = [];
  for (const id of adults) {
    if (rows.length >= 4) break;
    await page.evaluate((r) => window.__qoti.select({ kind: 'resident', id: r }), id);
    const walk = page.getByTestId('walk');
    if (!(await walk.count())) continue;
    await walk.click();
    await page.waitForTimeout(1500);
    const phase = await page.evaluate(() => window.__qotiWalk?.walking()?.phase ?? null);
    if (phase === 'door' || phase === null) {
      await page.evaluate(() => window.__qotiWalk?.stop());
      continue;
    }
    const wd = await settle(8);
    const walking = await sample();
    if (shots && rows.length === 0)
      await page.screenshot({ path: 'docs/build/screenshots/p7-chair-lane-walk.jpg', quality: 82 });
    await page.getByTestId('follow').click();
    const fd = await settle(12);
    const following = await sample();
    await page.getByTestId('follow').click();
    rows.push({ id, phase, wd, walking, fd, following });
    log('villager', id, phase, JSON.stringify({ walking, following }));
  }
  console.log(
    '| Villager | Walking: distance, draws (range), triangles | Following: distance, draws (range), triangles | Draws |',
  );
  console.log('|---|---|---|---|');
  for (const r of rows)
    console.log(
      `| ${r.id} (${r.phase}) | ${r.wd.toFixed(1)}, ${r.walking.draws} (${r.walking.range}), ${(r.walking.tris / 1e6).toFixed(2)} M | ${r.fd.toFixed(1)}, ${r.following.draws} (${r.following.range}), ${(r.following.tris / 1e6).toFixed(2)} M | ${(((r.walking.draws - r.following.draws) / r.following.draws) * 100).toFixed(0)}% |`,
    );
  await page.close();
}

await browser.close();
