import type { Duet } from '@qoti/sim';
import type { ComponentType } from 'preact';
import type { DuetStageUi } from '../../../app/duet';
import type { Session } from '../../../app/session';

/** What an act's own part of the stage is drawn from. */
export interface ActProps {
  session: Session;
  at: DuetStageUi;
  d: Duet;
  /** Its clock, in whole counts. */
  count: number;
  /** Its last beat has landed: they are standing back and looking. */
  closing: boolean;
}

export type ActUi = ComponentType<ActProps>;
