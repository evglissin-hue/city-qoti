# P7H report: the clockmaker and the beekeeper

Newest last. The master reads this file on `cycle/p7h-stories`.

## Before (2026-12-07)

The audit had no story table, so the first commit adds one (`tools/bench/src/audit.ts`: `StoryLedger`, `formatStories`; `AuditRun.stories` and `storyContested` in the JSON). Each hour it notes, per arc, the run day its arrival condition first held (ready), the day the character moved in (in), the hours it waited for a home with the condition holding, and the day each step closed. It also counts the hours two or more characters waited for a home at once.

`npm run audit -w @qoti/bench hazel` on the integration branch after P7.0 (run days; `.` is not yet; the last column of an arc is its finale):

| Run | Arc | Ready | In | Waited (h) | Steps closed on day |
|---|---|---|---|---|---|
| hazel/year (24 days) | inventor | 4 | 5 | 23 | none of 5 |
| | merchant | 7 | 9 | 46 | 10, 10, 16, 19, then none (2 left) |
| | musician | 10 | 11 | 21 | 19, 20, then none (3 left) |
| | herbalist | 13 | 13 | 3 | none of 5 |
| | stonemason | never | never | 0 | |
| hazel/village (44 days) | inventor | 4 | 5 | 23 | none of 5 |
| | merchant | 7 | 9 | 46 | 10, 10, 16, 19, then none |
| | musician | 10 | 11 | 21 | 19, 20, 36, 37, then none (1 left) |
| | herbalist | 13 | 13 | 3 | none of 5 |
| | stonemason | never | never | 0 | |
| hazel/newcomer (24 days) | inventor | 5 | 8 | 71 | none |
| | merchant | 11 | 12 | 25 | 13, 20, 21 |
| | musician | 16 | 17 | 25 | none |
| | herbalist, stonemason | never | never | 0 | |

What it says:

- **The one empty home is never fought over today**: 0 hours with two characters waiting at once, in every run. Each waits one to three days for a home alone (the merchant longest, 46 hours).
- **No arc finishes in the audit**, even in 44 days. The autoplayer reads only a few goals (a lantern, charm, a seat and flowers by the market, the lodge by the river, the partnership bench). The inventor sits on her first step (a baker) the whole run, the herbalist on hers (a garden bed by her door), the merchant on the Trading Post, the musician on four lanterns.
- **The stonemason never arrives** in 44 days (his arrival wants a quarry and a raid telegraphed).
- So "all seven arrive and both new arcs finish in the audit" needs the autoplayer taught to read story goals more widely, at least for the two new arcs. I will add that to the bench's together advisor for my arcs, and say in the done report what the other five would need.
- Order matters: `advanceStories` walks the rows in arc id order and sends one letter an hour, so `beekeeper` and `clockmaker` sort ahead of the other five and would take the empty home first. Their arrivals are staged with that in mind (below).
