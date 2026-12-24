// The autoplayer's advisors: one line each, alphabetical. Visit order is each advisor's
// `slot`, not its place here. An I3 track adds its advisor (seasons, festivals, nature, threats) as
// `advisors/<area>.ts` with a line below; its `plays` checks that its system exists, so a run plays
// every system it finds.
import { charter } from './charter';
import { civic } from './civic';
import { contracts } from './contracts';
import { festivals } from './festivals';
import { guide } from './guide';
import { hamlet } from './hamlet';
import { hearth } from './hearth';
import { lamps } from './lamps';
import { land } from './land';
import { money } from './money';
import { nature } from './nature';
import { places } from './places';
import { plan } from './plan';
import { projects } from './projects';
import { quarters } from './quarters';
import { shops } from './shops';
import { steam } from './steam';
import { storyfolk } from './storyfolk';
import { styles } from './styles';
import { supplies } from './supplies';
import { together } from './together';
import { townBook } from './townBook';
import { townPages } from './townPages';
import type { AdvisorDef } from './types';
import { village } from './village';
import { watch } from './watch';

export type { Advisor, AdvisorDef, AutoplayOptions, Pair, Visit } from './types';

// prettier-ignore
export const advisors: readonly AdvisorDef[] = [
  charter,
  civic,
  contracts,
  festivals,
  guide,
  hamlet,
  hearth,
  lamps,
  land,
  money,
  nature,
  places,
  plan,
  projects,
  quarters,
  shops,
  steam,
  storyfolk,
  styles,
  supplies,
  together,
  townBook,
  townPages,
  village,
  watch,
];
