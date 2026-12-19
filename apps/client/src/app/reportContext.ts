// P13: where the valley was when a report was made, for crash reports and notes to the builders
// (packages/protocol/src/reports.ts, ReportContext).
import type { ReportContext } from '@qoti/protocol';
import { SIM_VERSION } from '@qoti/sim';
import { BUILD_ID } from './perf';
import type { Session } from './session';

export function reportContext(session: Session): ReportContext {
  return {
    build: BUILD_ID,
    simVersion: SIM_VERSION,
    turn: session.mirror.lastTurn.value,
    tick: session.mirror.tick.value,
    hash: session.debug.lastHash,
    browser: navigator.userAgent,
  };
}
