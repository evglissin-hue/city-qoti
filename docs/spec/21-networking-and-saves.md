# 21. Networking and saves

## Model

Deterministic lockstep with a relay (P48). Both browsers run the same simulation. The room (a Cloudflare Durable Object online, `LocalRoom` offline) collects commands, orders them into **turns**, stores the log and snapshots, and relays presence. It never runs the simulation.

- A turn is emitted every 100 ms of real time while at least one seat is connected (and once more after the last seat leaves, to record its `sys.seatLeft`). Each turn carries the commands received since the last one, in arrival order, with server-injected `sys.*` commands first.
- The sim decides how many ticks a turn advances (`effectiveSpeed`, see `20-architecture.md`). Turns therefore carry no speed.
- Empty turns are broadcast (they advance time) but not stored: the log stores only turns with commands; replay fills the gaps.

## Messages

```ts
// packages/protocol/src/messages.ts
type C2S =
  | { k: 'hello'; valleyId: string; seat: SeatId; token: string; simVersion: string }
  | { k: 'cmd'; seq: number; cmd: Command }
  | { k: 'presence'; cursor?: [number, number]; tool?: string; cam?: [x: number, z: number, dist: number, yaw: number] }
  | { k: 'ping'; x: number; z: number; kind: 'look' | 'help' | 'build' }
  | { k: 'emote'; id: string }
  | { k: 'hash'; t: number; h: string }
  | { k: 'snapshot'; t: number; simVersion: string; data: string }   // base64 of gzip
  | { k: 'bye' };

type S2C =
  | { k: 'welcome'; seat: SeatId; valley: ValleyMeta;
      snapshot: { t: number; simVersion: string; data: string } | null;
      log: Turn[]; nextTurn: number; roster: RosterEntry[] }
  | { k: 'turn'; turn: Turn }
  | { k: 'presence'; seat: SeatId; cursor?: [number, number]; tool?: string; cam?: [number, number, number, number] }
  | { k: 'ping'; seat: SeatId; x: number; z: number; kind: 'look' | 'help' | 'build' }
  | { k: 'emote'; seat: SeatId; id: string }
  | { k: 'roster'; roster: RosterEntry[] }
  | { k: 'needSnapshot'; reason: 'periodic' | 'desync' | 'version' }
  | { k: 'resync'; snapshot: { t: number; simVersion: string; data: string }; log: Turn[]; nextTurn: number }
  | { k: 'reloadRequired'; simVersion: string }
  | { k: 'error'; code: 'BAD_TOKEN' | 'SEAT_TAKEN' | 'VERSION_MISMATCH' | 'TOO_LARGE' | 'RATE_LIMIT' | 'NOT_FOUND'; message: string };

interface ValleyMeta { id: string; seed: string; settings: ValleySettings; createdAt: number }
interface RosterEntry { seat: SeatId; connected: boolean }
type PresenceMsg = Extract<S2C, { k: 'presence' | 'ping' | 'emote' | 'roster' }>;
type PresenceUpdate = Omit<Extract<C2S, { k: 'presence' }>, 'k'>;
```

## RoomCore

Transport-agnostic logic in `packages/protocol`, wrapped by three adapters: `ValleyRoom` (Durable Object), `tools/dev-server` (Node `ws`), `LocalRoom` (browser).

```ts
class RoomCore {
  constructor(storage: RoomStorage, opts: { turnMs: number; now: () => number });
  open(conn: Conn): void;                  // waits for hello; closes after 5 s without one
  message(conn: Conn, msg: C2S): void;
  close(conn: Conn): void;
  step(): void;                            // the adapter calls this every turnMs
  receive(conn: Conn, raw: string): void;  // C1: parses a frame and enforces the size limits
  ready(): Promise<void>;                  // C1: storage loaded
  flush(): Promise<void>;                  // C1: queued storage writes done
}
interface Conn { send(msg: S2C): void; close(code: number, reason: string): void }
interface RoomStorage {
  getMeta(): Promise<StoredMeta | null>;   putMeta(m: StoredMeta): Promise<void>;
  appendTurn(turn: Turn): Promise<void>;   turnsAfter(t: number): Promise<Turn[]>;
  putSnapshot(s: StoredSnapshot): Promise<void>;
  latestSnapshot(): Promise<StoredSnapshot | null>;
  pruneTurnsUpTo(t: number): Promise<void>;
}
```

- `StoredMeta` holds the valley meta, SHA-256 hashes of the seat tokens, `nextTurn` (written every 50 turns and when the last seat leaves) and the active `simVersion`.
- Storage operations are queued so their order matches turn order.
- A seat can be connected once; a second connection for the same seat replaces the first (handy after a laptop sleeps).

## Join and catch-up

1. The client opens the socket and sends `hello` (the token travels in the message, never in the URL).
2. The room replies `welcome` with the latest snapshot (or `null` for a fresh valley, which the client generates from the seed), the stored turns after it, and `nextTurn`. It then injects `sys.seatJoined` into the next turn.
3. The client's worker loads the snapshot, replays turns up to `nextTurn - 1` as fast as it can (filling empty turns), and buffers live turns meanwhile. Status shows "catching up" until done.
4. Snapshots every 300 turns keep catch-up under about a second.
5. Reconnects: when the socket closes, or no frame arrives for 5 s (the room sends a turn every 100 ms, so silence means a sleeping laptop or lost wifi), the client replaces it after 0.5 s, then 1 s, 2 s and so on up to 30 s, with 25 percent jitter. *As built (P6)*: the watchdog looks once a second and counts only the silence it could have heard: a gap between two looks counts for two seconds at most (`net/silence.ts`), since in a longer one the page itself was frozen and the frames that came meanwhile wait unread behind the freeze. Counted whole, a page frozen for over 5 s (a second WebGL context made beside a partner's page on a shared software GPU took 20) dropped its live socket, and the command sent next with it. A socket that is really gone is still replaced, a few seconds after a sleep, and a little later on a page that is slow all along. A command sent while the socket is not open is still dropped (`OnlineRoom.send`). The `online` event and the tab becoming visible retry at once. Closes that retrying cannot fix (bad hello, replaced by another tab, bad token, unknown valley, version mismatch) stop the retries. Each new `welcome` re-initializes the worker from its snapshot and log while the valley stays on screen; status goes `offline`, `connecting`, `catching-up`, then `live`.

## Snapshots and backups

- Every 300 turns (30 s) the room sends `needSnapshot` to the seat connected longest; the client replies with a snapshot of its current turn. The room stores it and prunes turns up to it. It accepts unsolicited snapshots too, ignores ones older than its latest, and keeps the latest 20 plus the newest snapshot of each in-game season (`retainSnapshots`).
- The room also asks the longest-connected seat for a snapshot when a turn sets speed 0. Clients send one when they pause and when the tab is hidden (`visibilitychange`), and label every snapshot with the season ("Year 2, Summer", the optional `label` on the `snapshot` message).
- **Retention**: the latest 20 snapshots, plus one per in-game season as a named backup ("Year 2, Summer").
- **Export** (`.qoti`): gzip JSON `{ format: 1, meta, snapshot, log }`. **Import** creates a new valley from a file.

## Desync detection

- Every 50 turns each client sends `hash` for that turn.
- If two seats report different hashes for the same turn: the room asks the seat connected longest for a snapshot (`needSnapshot` with reason `desync`, once until it answers or leaves), stores it like any snapshot, then sends `resync` to the other seat(s) with the snapshot, the stored turns after it and `nextTurn`; live turns emitted meanwhile are buffered and follow the `resync`. With `?debug`, `window.__qoti.corrupt()` applies a local-only turn so tests can force this. Both clients keep a debug dump (snapshot plus the last 300 turns) for download from the debug overlay.
- More than 3 desyncs in an hour shows a "this is a bug, please send the dump" notice.

## Version changes

- Until C2C builds this hand-over, a hello with a different `simVersion` is refused with `VERSION_MISMATCH` while another seat is connected; with nobody else connected, the newcomer's version becomes the active one.
- A client whose `simVersion` differs from the room's active version, while seats with the old version are connected: the room asks an old client for a snapshot, sends `reloadRequired` to the old clients, then admits the new client from that snapshot. Nothing is lost.
- If no one is connected, the new client loads the latest snapshot (migrating by `saveVersion`) and becomes the active version. Turns after that snapshot from an older `simVersion` cannot be replayed and are dropped (at most about 30 s of play, rarer thanks to snapshots on pause and leave). The client shows a short notice.
- *Save versions*: 1 (I0), 2 (I1), 3 (I2), 4 (I3), 5 (P1: a town's optional `calling`, and a building's optional `custom.windowFlowers`) 6 (R1, the fresh start: the zones-first Ledger's state; older saves are refused, below), 7 (P2, the R1 playtest: `demand.starts`, the grown sites started on a day, `{ day, n }`, for the growth pass's second run; the first migration since the fresh start adds it as `{ day: -1, n: 0 }`, with a test that a version 6 valley opens and hashes as a fresh version 7 one) 8 (R2.0, the evening round: footfall, places, gaps, street names, the evening's tally, the evenings need, the lot fields and storeys, the `round` RNG stream; migrated from 7) and 9 (R3.0, masters and the Town Book: every per-good array grows to the twenty-five goods, a keeper's working days become their `craft`, a level 3 business keeps its level and a keeper with four hearts is its master, a frozen river keeps the skating spots it had, and the supplies, masters, Town Book and thread slices start empty; `state/migrate9.ts`, tested on a real version 8 valley, `v8-willow-day70.json`).
- *Version 10* (P7.0, the town's wish memory, Village projects and the County Show): `wishMemory` (what the town remembers of each wish template: when it was last offered, and the tick it rests until), `projects` (the one Village project under way, and the finished ones) and `show` (the County Show's results, the newest eight years, oldest first) are added empty. `state/migrate10.ts`, 9 to 10, is frozen (it reads no system code or content) and idempotent; it is tested on a real version 9 Village, `v9-ember-day84.json` (seed ember, 84 days, written at 63d32a68), and from versions 6 and 8 through every step. A story arc added to content later needs no migration: the stories pass adds its row (`ensureStoryRows`).
- *Version 11* (P8, the first days guide as two task lists): the `guide` slice keeps its shape and changes its meaning. `doneTicks` is now indexed by task in the content guide's order (the tick a task was done, 0 while it is open, -1 for a task left out when the guide finished) and `step` counts the tasks done; before, `doneTicks` held the finished steps' ticks in step order and `step` was the open step's index. The list of tasks changed as well, so progress does not carry over by index: `state/migrate11.ts`, 10 to 11, empties an older valley's progress (`step` 0, `doneTicks` empty) and keeps `over` and `hidden`. A guide still open is ticked again by the first hourly check, for every task whose goal already holds; a guide that is over stays over and reads as closed, not finished, so its farewell does not open again. Frozen and idempotent, tested on a real version 10 valley three days in, `v10-hazel-day3.json` (seed hazel, written at 68098bb7, the old guide six steps along), and on the version 9 Village through both steps.
- *Version 12* (P9I, gatherings): a new `gatherings` slice: `list` (the picnics and tea parties set out, under way, or over and waiting to be packed up: id, kind, middle tile, day, the seat that hosted, the tick it was set, stage `set`, `on` or `over`, the goods taken as [good index, units], the guests chosen at its hour sorted by id, those who came, and why it was called off and when the site clears), `last` (the last day each kind was held, as [kind, day]) and `firsts` (the kinds the Chronicle has written up). `state/migrate12.ts`, 11 to 12, gives an older valley the empty slice; the slice is in the hash. Frozen and idempotent, tested on a real version 11 valley three days in, `v11-hazel-day3.json` (seed hazel, written at e8e94fc2 with `TUNE_SAVE=... npm run tune -w @qoti/bench 3 hazel`), which loads, plays on, and saves and loads to the same hash (`packages/sim/test/saves/version-11.test.ts`).
- *Version 13* (P12.0, one valley): `marks` (what the valley keeps of its troubles, one a kind: where, the building that says so, a line a trouble, the memorial piece, the years kept), `projects.turnOut` (the turn-out called, and the season of the last call), `carrier.shipped` (units ever sold out of the valley, by good index) and `carrier.first` (the goods put first when the room out runs short) are added empty. `settings.lean` is optional and set only at founding, so an older valley has no lean and plays on as it did. `LiveRaid.held` (the spots that hold on a raid night) is optional too: a raid in flight in an older save has none and plays out as raids did. `state/migrate13.ts`, 12 to 13, is frozen (it reads no system code or content; the goods count for `shipped` comes from the save's own carrier rows) and idempotent, tested on a real version 12 valley fourteen days in, `v12-hazel-day14.json` (seed hazel, written at 635c093d with `TUNE_SAVE=... npm run tune -w @qoti/bench 14 hazel`), which loads, plays on, and saves and loads to the same hash (`packages/sim/test/saves/version-12.test.ts`). Watched ground is derived and never saved.
- *Version 14* (I4.0, the Town): the era (`era`: the Old Age since founding), districts (`districts`, and the `district` map layer, all zeros), trade contracts (`agreements`) and guests (`tourism`) are added empty. Three goods are appended after the twenty-five (coal, glass and tea), so every per-good array grows by three: zeros, -1 for a household's sightings, the base price for prices, 1000 for a neighbor's drift and impact. Port Amberly's trade row joins the neighbors last (a neighbor's index seeds its drift, so the others keep theirs); the Steam Engine, Glassworks and Printing Press innovations get locked rows in sorted place; every money array gains the `forfeits` slot. `charter.sealed` is set from a weathered trial (the Village's First Winter), so the record survives the Town's trial taking the one trial slot; a valley mid-trial has none until it is weathered. `state/migrate14.ts`, 13 to 14, is frozen (it keeps its own small tables: the goods count, the three base prices, the categories count, the neighbor and innovation ids) and idempotent, tested on a real version 13 Village sixty days in, `v13-willow-day60.json` (seed willow, written at 0bd03536 with `TUNE_SAVE=... npm run tune -w @qoti/bench 60 willow`: its First Winter weathered, masters, Town Book pages and lit lamps), which loads, plays on with the Town Charter off the board, and saves and loads to the same hash (`packages/sim/test/saves/version-13.test.ts`).
- *Version 15* (E1.0, two at the table): eight slices are added empty (`state/migrate15.ts`); what each holds is in `23-two-at-the-table.md`.
- *Version 16* (P18, the town asks): `guide.asks` (what the founding families asked for: the wish, who and which family, when it was had, where it is, and the first evening at it) and `nature.missed` (hours in which a species could have been seen and was not, by species, sorted) are added empty. A valley whose families are in already was asked for nothing, so its first-wish task takes anybody's wish as it did, and its first evening is ticked by the next look round. `state/migrate16.ts`, 15 to 16, is frozen and idempotent, tested on a real version 15 valley in the middle of its first days, `v15-willow-day2.json` (a river valley played by the card alone until noon of its second day at a79b575; `packages/sim/test/saves/version-15.test.ts`).

## The fresh start [R1]

The zones-first rebuild changes what a town is made of (goods, buildings, households' baskets, trade), and the owner chose to start fresh rather than convert (2026-11-10; P53's one exception).

- `SAVE_VERSION` is 6 from R1.0 (on `cycle/r1x-integration`; it reaches `main` with R1X's one merge). `deserialize` refuses a save under 6 with `OLD_VALLEY` instead of migrating it (`OldValleyError`, `isOldValley` in `@qoti/sim`; `OLD_VALLEY` is also a protocol error code). Migrations 1 to 5 and their tests are removed, and the rule that every change to saved state bumps the version and adds a migration with a test holds again from 6 on (R2 and R3 each do; P2's 6 to 7 adds the day's growth starts, R2.0's 7 to 8 is `state/migrate8.ts`, both tested on a real version 6 save; R3.0's 8 to 9 is `state/migrate9.ts`, tested on a real version 8 save and from version 6 through every step).
- The title screen keeps listing older valleys, grayed out: "Founded under the old rules. It cannot be opened in this version." Each offers Save its file (the stored snapshot's bytes, untouched) and Remove. Opening an old `.qoti` file says the same. Nothing is deleted on the device or the server by the update; an online room answers a hello for an old valley with `OLD_VALLEY`.
- The last commit of the old rules is tagged `chains-final`, so an old valley file can still be opened from a checkout of that tag.
- The R1 wave is built on its integration branch and reaches `main` in one merge, so the live link is never half rebuilt. V2 merges to `main` as it goes: it touches no sim state.

## Presence

- Never part of sim state. A cursor is the world point under the pointer, to a 32nd of a tile, sent up to 10 times a second while it moves (the room allows 12 per second per seat) and an empty presence once the pointer has been off the valley for a moment. The receiving client plays the points back a gap or so behind, at the pace they came, and smooths the corners, so a partner's cursor glides instead of hopping between tiles. Pings and emotes are rate-limited to 2 per second. The roster counts a seat as connected from its hello until it leaves.
- The room relays presence to the other seats immediately (not in turns).

## Offline solo

`LocalRoom` runs `RoomCore` in the main thread with an IndexedDB storage adapter (one database per valley) and an in-memory connection. Same code path as online. Moving a solo valley online [I2] is export, then import.

## Hosting

One Cloudflare Worker named `city-qoti` serving the client build as static assets, plus the `ValleyRoom` Durable Object class (SQLite storage).

| Route | Purpose |
|---|---|
| `GET /*` | client (single-page fallback to `index.html`) |
| `POST /api/valleys` | create: returns `valleyId` and two seat tokens with invite links |
| `GET /api/valleys/:id/ws` | WebSocket upgrade, handled by the valley's Durable Object |
| `GET /api/valleys/:id/export` | download `.qoti` (seat token in an `Authorization` header; C2C, answers 501 until then) |
| `GET /api/valleys/:id/old-file` | [R1X] the newest stored snapshot's bytes of a valley saved before version 6, untouched (any seat token in an `Authorization` header; 409 for a current valley), so the title screen can offer Save its file |
| `POST /api/valleys/import` | create a valley from a `.qoti` file (C2C, answers 501 until then) |
| `GET /version.json` | `{ simVersion, build }` for update checks (a static file emitted by the client build) |
| `PUT /api/valleys/:id/images/:entry` | [I3] store a Chronicle snapshot for an entry (seat token in an `Authorization` header) |
| `GET /api/valleys/:id/images/:entry` | [I3] that snapshot, or 404 (seat token required) |
| `GET /api/valleys/:id/images` | [I3] the entry ids that have a snapshot (seat token required) |
| `PUT /api/valleys/:id/perf`, `GET` | [V2.0] Measure this laptop's runs (seat token required; `22-quality.md`) |
| `PUT /api/valleys/:id/reports/:kind`, `GET /api/valleys/:id/reports[/:kind]` | [P13] what the valley keeps for its builders: crash reports, notes to the builders and frame times (seat token required; Reports, below) |

Durable Object SQLite schema:

```sql
CREATE TABLE meta (k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE turns (t INTEGER PRIMARY KEY, cmds TEXT);
CREATE TABLE snapshots (t INTEGER PRIMARY KEY, sim_version TEXT, label TEXT, created INTEGER, data BLOB);
CREATE TABLE images (entry INTEGER PRIMARY KEY, type TEXT, created INTEGER, data BLOB); -- [I3]
CREATE TABLE reports (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT, created INTEGER, data TEXT); -- [P13]
```

**Chronicle snapshots** [I3] (C5F; `packages/protocol/src/images.ts`): when a notable Chronicle entry arrives with a `snapshot` (focus and radius), the lowest connected seat's client takes a small picture with the renderer's `capture` (320 by 200, WebP) and uploads it keyed by valley and entry id. The other seat fetches it a few seconds later. One `handleImage` serves the Worker's `ValleyRoom` (its SQLite `images` table), the dev relay (memory, saved beside the valley as `<id>.images.json`) and solo valleys (IndexedDB, an `images` store, through the same function), so the rules hold everywhere:

- A seat token in `Authorization: Bearer <token>` on every call; anything else is 401.
- WebP, PNG or JPEG only (415 otherwise; the first bytes must match the type, 400 otherwise), at most 256 KB (413).
- The first write for an entry wins (a second PUT answers 200 with `stored: false`), so an entry gets one picture whichever seat sent it.
- At most 200 pictures a valley; past that the oldest entries' pictures go.
- Pictures never enter sim state, hashes or turns, and in I3 a `.qoti` export leaves them out (a valley moved online or opened from a file starts with an empty album).

**Reports for the builders** [P13] (`packages/protocol/src/reports.ts`): what a valley keeps so the next build session sees what the players saw, beside the perf runs and like them never in sim state, hashes, turns or a `.qoti` export. Three kinds, one `handleReport` for the Worker's `ValleyRoom` (its SQLite `reports` table, one row a report, under the row limit), the dev relay (memory, saved beside the valley as `<id>.reports.json`) and solo valleys (the device's local storage, trimmed the same way, a note's picture left out):

- **crash**: an error the game did not catch (the interface's error boundary, the window's `error` and `unhandledrejection`, the sim worker's own error), with the message, the stack, the build, the sim version, the turn and tick, the last state hash and the browser (`app/crash.ts`). At most five a page, each kept once. The player sees a calm card with a way on (Carry on, or Reload the valley); a fatal one, whose part of the screen is gone, stands over the valley.
- **note**: a note to the builders, one line from either seat (F8, or the menu's A note to the builders), with a JPEG of the view (at most 320 KB), the camera (`__qoti.view` puts it back), the lens, the preset, the turn, tick and hash and the build (`app/builderNote.ts`).
- **frames**: frame times from ordinary play, histograms by preset and by what the frame drew (`22-quality.md`, Measuring the laptops).

The rules: a seat token in `Authorization: Bearer <token>` on every call (401 otherwise), the seat and the time stamped by the server, never the body; JSON bodies capped by kind (24 KB a crash, 328 KB a note, 16 KB frames; 413 past it), only known fields kept and long text cut (500 characters a message, 8,000 a stack, 600 a note); a valley keeps the last 20 crashes, 30 notes and 60 frame samples. `GET` lists every seat's reports, oldest first, or one kind's. `npm run notes -- '<valley link>'` (`docs/ops/notes.md`) writes them up under `docs/playtests/`.

- The turn timer is a `setInterval` while at least one socket is open (standard WebSocket accept, not hibernation). If timers prove unreliable on the platform, fall back to client heartbeats: each client sends a heartbeat every 100 ms and the room emits a turn on the first heartbeat of each new 100 ms slot.
- Invite links look like `https://<host>/#v=<valleyId>&s=1&k=<token>`. The fragment never reaches servers or logs; the client moves it into local storage and clears it from the address bar.

**Deploying** (one time, by a human):

1. Create a free Cloudflare account.
2. On a laptop: `npx wrangler login`, then `npm run deploy`. It prints the game's URL.
3. Optional: add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` as GitHub secrets to enable the deploy workflow on `main`.

Two players for a few hours a day should fit comfortably in the free tier; check current limits when deploying.

## Security and privacy

- Valley ids and seat tokens are 128-bit random values. Tokens are stored only as SHA-256 hashes and never logged.
- Limits: `cmd` 8 KB, `snapshot` 8 MB, `presence` 256 B; 30 commands per second per seat. Oversized or excessive messages get an `error` and are dropped.
- [I3] Chronicle pictures are the only stored files: seat token required to read or write, 256 KB each, images only (type and first bytes checked), 200 a valley, never shared beyond the valley's two seats.
- [P13] Reports for the builders stay with the valley, readable only with one of its seat tokens: the players' own notes, what went wrong and how smoothly it drew. Frame times can be turned off in Settings. Nothing goes anywhere else.
- Same-origin only. No analytics, no third-party scripts, no personal data beyond display names.
