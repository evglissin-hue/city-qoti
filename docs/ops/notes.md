# Notes, crashes and frame times from play

A valley keeps a few things for its builders, beside its turns and never in them
(`docs/spec/21-networking-and-saves.md`, Reports):

- **Notes to the builders.** Either player presses **F8** (or opens the menu and picks **A note to
  the builders**), writes one line and presses Send. The note goes with a picture of the valley as
  it looked, where the camera stood, the lens, the preset, the turn and the build.
- **Crash reports.** When something in the game breaks, the player sees a calm card (**Something
  came loose**) with a way on, and the error is kept with the turn, the state hash and the build.
- **Frame times.** Every few minutes of ordinary play, how smoothly the valley drew on that laptop,
  by preset and by what was on screen (moving, resting, idle). **Settings, Share frame times** turns
  it off.

Nothing leaves the valley: reading any of it takes one of the valley's seat tokens.

## Pulling them into the repository

You need a link with a seat token in it. The invite link works: in the game, open the menu, pick
**Invite your partner**, then **Copy link** (the founder's laptop keeps it). Then, in the
repository:

```sh
npm run notes -- 'https://city-qoti.<subdomain>.workers.dev/#v=<valley>&s=1&k=<token>'
```

It writes `docs/playtests/notes-<date>-<valley>.md` (or the file named with `--out`): the notes with
their text, a line to stand where each was written, the crash reports with their stacks, a table of
frame times per laptop and preset, and the Measure this laptop runs. The notes' pictures go to
`shots/notes/`, which git ignores: look at them, and attach the ones that matter to the pull request
instead of committing them.

The link is a key to the valley. Keep it out of commits, issues and chat; the script never writes it
down.

## Standing where a note was written

Open the valley with `?debug` added to the address (before the `#`), then paste the note's line in
the browser console:

```js
__qoti.view({ x: 70, z: 96, distance: 60, yaw: 0.5, pitch: 0.79 })
```

The camera goes exactly there. The note's turn and tick say when; the build says which version of
the game the player had.

## Locally

The dev relay keeps the same reports beside each valley (`.devdata/<valley>.reports.json`), so
`npm run notes -- 'http://localhost:5173/#v=<valley>&s=1&k=<token>'` works against `npm run dev` too.
A solo valley keeps its reports in that browser only (`__qoti.reports()` with `?debug` lists them).
