# P7I: Village projects: something big, built together

**Iteration**: P7 (`cycle-p7-voice-and-village.md`, its Common rules). **Model**: Opus. **Branch**: `cycle/p7i-projects` from the integration branch after P7.0. **Wave**: two, alongside P7G, P7H and P7J.

## Goal

A building goes up today when its materials arrive and its builders have worked it. Nothing but the festival turns the whole village out for one thing. When this track is done, a Village can take on one project at a time: a barn raising, a bandstand on the green, a beacon on the hill, or the carved sign at the gate.

- Either of you starts the project and picks its site.
- The Ledger sees the materials come in, stage by stage.
- The Hearth calls the work days. On a work day the village turns out: volunteers walk to the site in the morning, work through the day, and the piece rises a stage at a time over three to five days.
- When it is finished, the band plays a fanfare, the Chronicle writes it down, and the town has something new to do or see.

## What exists

- **Construction** (`packages/sim/src/systems/construction/`, `systems/economy/api.ts`): a building under construction keeps `rt.construction` (the cost paid, materials in, work done). Haulers bring the materials and builders do the work, up to what the materials allow (`allowedWork`).
- **Residents' days** (`systems/residents/schedule.ts`): work, outings and the evening round, by the hour. The festival (day 6, 18:00 to 22:00) and P5G's moments gather folk; pose providers stage them on the client (`render/poseProviders.ts`).
- **Village content already standing**, which projects must not duplicate:
  - the maypole (a pattern's unlock, `villagePatterns.ts`);
  - the bell tower (a Watch building);
  - the Stone Bridge (the stonemason's finale);
  - the town hall's belfry.
- **The look**: P4A's schematic cards, the building kits (`packages/art/src/kits/`), scaffolding if any exists (check `kits/` and `render/layers/buildings.ts` for the construction look).
- **P7.0**:
  - `ProjectDef` in content: stages of materials and work days, the finished piece, unlocks, rank;
  - `state.projects`: the active project, its site, stage, materials in and work days done, and the finished list;
  - commands `project.start`, `project.workDay` and `project.cancel`; events `project.updated` and `project.done`;
  - the `project` stinger.

## Direction (the master's)

1. **One at a time, together.** At Village rank, a Projects panel (opened from the town hall and the toolbar) lists the projects the town can take on, with what each needs and what it gives. Either seat starts one and places its site with a ghost, as for a building. The other seat sees it at once, with a Chronicle line. Only one runs at a time. Either seat can cancel it, after a confirm; whatever was delivered goes back to the stores.
2. **Stages.** A project has three to five stages. Each stage first needs its materials delivered: the Ledger's part, through the construction path, with haulers bringing them as for a building and the stacks shown on the site. Then it needs one work day.
3. **Work days.**
   - When a stage's materials are in, the Hearth calls a work day for the next day (`project.workDay`).
   - On the day, from 09:00 to 16:00, volunteers come instead of going to work: residents in a good mood, a few at first and more for a happier town, up to a cap. They walk to the site and work, and the stage is done at 16:00 if enough came.
   - No work day in a storm (it moves to the next fair day, with a note), on a festival day or on the County Show's day (P7J).
   - The town never goes hungry for a project: volunteers never take the last workers from food, and the panel shows which workplaces will lose the day before you call it.
4. **The finish.**
   - The finished piece stands on the site. The `project` stinger plays, the Chronicle writes a line, and a small gathering admires it (P7B's proclamation provider if it fits, else your own).
   - Four to start, checked against content for duplicates:
     - the carved **village sign** at the gate, with the valley's name: the small first one, three days;
     - a **barn raising**, a great barn: storage, and a barn dance on an autumn evening;
     - a **bandstand** on the green: the festival band plays from it, and P7C's musicians on fair days;
     - a **beacon** on the hill, lit at festivals and when a raid is telegraphed.
   - Each gives charm and one thing to do or see, not a number alone.
5. **Seen.** The site is drawn in stages (pegs and string, stacks, scaffolding and frames, the finished piece). Volunteers carry tools with poses of their own. The panel and card are in P4A's schematic style.

## You own

- `packages/sim/src/systems/projects/**` and `packages/sim/src/commands/projects.ts` (registry lines), `packages/content/src/projects.ts` (and its list line)
- A projects layer (`render/layers/projects.ts`, one registry line), the volunteers' poses (a provider, one registry line), the panel and card (`ui/panels/Projects.tsx`), the pieces' art (kits, one export line each)
- Tests and shots

Not yours: the contracts (P7.0), the construction system's internals (use them; an additive hook if you need one, listed in the report), the stinger's player, the County Show (P7J).

## Tasks

1. **Before**: a Village's day at the town hall, the green and a building site; what residents do from 09:00 to 16:00.
2. The village sign end to end (start, materials, one work day, the finish): the **direction check**, with shots and the sim test.
3. The other three projects, the panel, the art and the volunteers.
4. Tests, which are also the dead-end checks:
   - every project can finish from where it starts, in a reachable town;
   - cancelling gives back what was delivered;
   - work days skip storms, festival days and the Show;
   - volunteers never take the last workers from food;
   - only one project runs at a time, and both seats see the same state;
   - the same seed gives the same days, and a save loaded mid-project carries on.
5. **After**: shots of each stage and finish, and a work day at dawn, at noon and at 16:00; the audit's numbers (days to finish each project, and food on work days).

## Acceptance criteria

- [ ] Four projects, started by either seat, built in stages from the Ledger's materials and the Hearth's work days, three to five days each.
- [ ] Work days turn the village out, skip storms and festivals, and never starve the town; cancelling refunds.
- [ ] Each finish plays the stinger, writes the Chronicle and gives the town something to do or see.
- [ ] Medium and Low budgets hold; typecheck, lint, unit tests, bench, e2e and the dead-end tests pass.

## As built (P7I, 2026-12-07)

The sim, the content, the panel, the art and the autoplayer are in; `docs/spec/12-hearth.md` (Village projects, As built) has the rules and `docs/build/p7i-report.md` the direction check, the numbers and the shots. Calls the brief did not make: the beacon's last stage is timber (firewood is the hearths'); the hands of a short-handed work day are kept on the site's `construction.workDone`, so a small town finishes over another day and nothing dead-ends; the village sign's `unlocks` gate the other three; the great barn stores Food, Fuel and Materials and holds a dance on autumn day 3, 19:00 to 22:00; the bandstand gives `bandstand-green`. Open: the three additive `ProjectView` fields asked in the report (volunteer ids, the workplaces losing hands, the hands so far), a shot of the great barn, and the bench and full checks after merge.
