# Screenshots

Screenshots belong on the pull request (drag them into its description) or in a CI artifact, not in the tree. This folder keeps a small curated set that the spec and the concept viewer show:

| Files | Why they stay |
|---|---|
| `v0-*.jpg` | The V0 concept stills: the look direction the owner and Kat picked (`17-presentation.md`, `30-roadmap.md`) |
| `v1x-compare-*.jpg` | V1X's sheets with the concept, the before and the after side by side (`22-quality.md`) |
| `c4e-village-town.png` | The concept viewer's "Today" still (`docs/concepts/v0-look/`) |
| `*.md`, `*.txt` | Perf tables and counts the quality spec cites (text, not pictures) |

Everything else (3,194 pictures and one clip, about 2 GB) left the tree on 2026-12-19 in P13 (`cycle-p13-quality-pass.md`). The briefs and the spec still name many of them; they are all in history.

## Getting an old shot back

```sh
# Which commit removed it (the last one that still had it is that commit's parent):
git log --diff-filter=D --format=%h -1 -- docs/build/screenshots/r3x-chair-01.jpg
# Write it out beside you, without touching the tree:
git show <that-commit>^:docs/build/screenshots/r3x-chair-01.jpg > r3x-chair-01.jpg
```

A shallow clone may not hold the old blobs: `git fetch --unshallow` first, or browse the file on GitHub at the commit before the removal.

## Where new shots go

- End to end specs write to `apps/client/test-results/shots/` (ignored; CI uploads it with the Playwright report).
- The shots tool (`npm run shots`, `tools/shots/`) writes to `shots/` at the repository root (ignored).
- `test/repo-images.test.ts` fails when the pictures and clips in the tree pass their byte budget, so the folder cannot quietly grow back.
