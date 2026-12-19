// The guide advisor (C5H): the two players read the County surveyor's lists and carry on with
// their own plan. It plays while the first days guide is open, notes each task the surveyor ticks in
// the action log (P8: the guide is two task lists, ticked in any order), and proposes nothing, so the
// guide never changes what the autoplayer builds (the tune numbers stay put). guide.long.test.ts checks
// what playing sensibly ticks anyway.
import { content } from '@qoti/content';
import type { Planner } from '../planner';
import type { Advisor, AdvisorDef } from './types';

class Guide implements Advisor {
  private read = new Set<number>();
  constructor(readonly p: Planner) {}

  visit(): void {
    const g = this.p.w.guide;
    if (g.over) return;
    for (let i = 0; i < content.guide.steps.length; i++) {
      if ((g.doneTicks[i] ?? 0) <= 0 || this.read.has(i)) continue;
      this.read.add(i);
      this.p.actions.push(`task: ${content.guide.steps[i]!.id} (ticked, filed)`);
    }
  }
}

export const guide: AdvisorDef = {
  id: 'guide',
  lane: 'hearth',
  slot: 90,
  plays: (_opts, w) => !w.guide.over,
  create: (p) => new Guide(p),
};
