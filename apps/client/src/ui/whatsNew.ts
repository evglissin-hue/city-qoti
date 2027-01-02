// What is new in the game, in Tobias Merriweather's hand: a short note in the corner pile after an
// update, read once in each browser. Every cycle that changes what a player sees or does adds one
// entry at the top of WHATS_NEW (docs/spec/22-quality.md, Definition of done): a few lines on what a
// player will notice, in the surveyor's voice, never how it was built.
import { readJson, writeJson } from '../app/storage';

export interface NewsEntry {
  /** The day it went out, YYYY-MM-DD, which is also its id: one entry a day at most. */
  date: string;
  /** One to six lines, each a sentence or two. */
  lines: readonly string[];
}

/** Newest first. */
export const WHATS_NEW: readonly NewsEntry[] = [
  {
    date: '2027-01-02',
    lines: [
      'I have stopped asking for benches. The people who want one ask for it themselves now, and then they go and sit on it.',
      'Two families are at the gate at six these days. They used to come at eight. I have had to get up.',
      'I no longer point at things the moment you arrive. I count to twenty first. It has been very hard for me.',
      'On the first evening they all go and look at what you made them. You may go along. Nobody will mind.',
      'You can see the river from where you come in. It was there before. We had been standing with our backs to it.',
      'If you have been waiting for a stag beetle: so has it. It is getting impatient, and that helps.',
    ],
  },
  {
    date: '2026-12-31',
    lines: [
      'Nobody walks like anybody else now. I am told that I march. I had thought it was a stroll.',
      'People have hands. They keep them in pockets, behind their backs and on their hips, and one or two talk with them.',
      'There is one ring round the maypole, and everybody in it has hold of somebody. The rest of us clap. I clap very well.',
      'The cows have knees. I had not liked to say anything.',
      'Rabbits are the size of rabbits again. The ones by the path used to look me in the eye.',
      'Folk go in at their doors. They used to get within a step of them and not be there, and I never got used to it.',
    ],
  },
  {
    date: '2026-12-30',
    lines: [
      'I used to hand people a letter at the gate. It is a postcard now. Several founders have thanked me for saying less.',
      'One thing at a time, and I chalk the ground where it goes. The chalk washes off. The cottages do not.',
      'A river and a shrine on a hill do not want the same first morning. I have stopped pretending that they do.',
      'You can look three valleys over before you pick one. There are pictures. I am not in any of them. I did ask.',
      'Two of you get half my list each. I tick a thing off when it is done now, not when I next look up from my tea.',
      'A house turns its own door to the road, and a road goes round a shed. R and F are for people who know better.',
    ],
  },
  {
    date: '2026-12-29',
    lines: [
      'Everybody has stopped running. I asked why they ever did. Nobody could remember, and two of them were out of breath.',
      'When you stop the clock the whole street stops with it, one foot up. I practiced. I fell into a hedge.',
      'Geese do not stop for anybody. I have looked into it. They were very short with me.',
      'Leave the fiddler for the woods and he fades out behind you. Come straight back and he has not lost his place.',
      'I have looked up into the cherry trees by the shop. There are leaves all the way in.',
    ],
  },
  {
    date: '2026-12-28',
    lines: [
      'A lamp lights this side of a wall now and not the other. I had stopped noticing. The wall had not.',
      'After dark you throw a shadow at every lamp you pass. Mine is taller than I am and walks better.',
      'Somebody has painted DO NOT PAINT ON THIS WALL on a wall, in letters a yard high. I have written to them about it.',
      'There are daisies on the green, and clover. Nobody sowed them. Nobody has owned up either.',
      'The grass is long along every wall, where a scythe cannot get. I have told people it is a policy.',
      'An old front or two has let go of its plaster. There were bricks under it all along, which is a relief.',
    ],
  },
  {
    date: '2026-12-27',
    lines: [
      'T turns the card over and leaves the view alone. F and G tilt it. I had been blaming my neck.',
      'Fog goes home at about ten and comes back with the lamps. It also stands aside for anybody holding a tool.',
      'Yards have given up their corners and wander into the grass like the rest of us. In winter they go under the snow.',
      'The green will have its oak, however full the town is. It may be a walk. Oaks are worth a walk.',
      'The small map has noticed the seasons. It was summer on it in January, and I said nothing for weeks.',
      'The days you missed are folded up under this one. There are rather a lot of them. I notice things.',
    ],
  },
  {
    date: '2026-12-26',
    lines: [
      'Look in at a lamp tonight: there is a flame in it, and four panes to keep the wind off. I counted two hundred and lost my place.',
      'Shops show their goods in the window now. I went out for ink and came home with a hat.',
      'Stand close and a neighbor looks back at you. I have taken to brushing my coat.',
      'If two hares are boxing in the spring meadow, do not step in. I did. She has a very good left.',
      'The sun now reaches the roofs before the street. I have been up to check. Twice.',
      'The cherries now flower before they leaf. I have moved my morning walk accordingly.',
    ],
  },
  {
    date: '2026-12-25',
    lines: [
      'A card is dealt at six: three things and no more. What you notice walking out by lantern goes on the next one. I notice drains.',
      'Places remember now. Somebody leaves a ribbon or a cork where a thing happened, and I have tied a bow at each on the map.',
      "Some things take two: the bells, the green's oak, the long bridge. If you are one, a neighbor lends a hand. It was nearly me.",
      'Before a season you are dealt a hand of cards, and in the middle of it two petitions and one seal. I have opinions on hens.',
      'Somebody has been up at four. I counted the footprints. There is a board on your table for whatever you find.',
      'The river, the wood and the hill each give notice in autumn of what they will do by winter. I have it in writing, in mud.',
    ],
  },
  {
    date: '2026-12-24',
    lines: [
      'I have walked the river from end to end. It bends. I had it down as straight, and nobody said a word.',
      'You can see the bottom of it now: gravel, weed, a deep green run under the far bank, and the sky lying on top.',
      'Every road has a bridge of its own. The footpath gets two logs and a pole to hold. I held it.',
      'There are seven kinds of tree and at last I can tell which is which. One in thirty is very old and will not be hurried.',
      'The woods have an edge to them: bramble, foxgloves, bluebells in spring. In autumn the birches go first and the oaks last.',
      'The meadows are sown by name: cowslips in April, poppies in June, knapweed by August. I have stopped writing down grass.',
    ],
  },
  {
    date: '2026-12-23',
    lines: [
      'The County sent a painter. She has done the whole valley over in poster color and drawn round it in ink.',
      'If the ink is too much, Settings has a lighter hand, or none. I have grown fond of it.',
      'No two houses are quite alike now. Turrets, galleries and roses round the door; I blame ambition.',
      'The hall has a clock tower under a copper spire, and every trade can be told from across the river by its roof.',
      'Your signs are enamel and your books are bound in cloth. Everything is where you left it, and every key still works.',
      'Do look at the duck pond. There are ducklings. I counted twice, for the record.',
    ],
  },
  {
    date: '2026-12-22',
    lines: [
      'A sealed Village now finds a Town Charter on the board. It is longer. Each line is ticked once and stays ticked.',
      'Claim the Town and a gang calls at dusk on day 5. See it off and the Age of Steam begins: brick, gas lamps, smoke.',
      'A Town can be drawn into districts, each with a policy and a style. The builders restyle what stands, if you ask.',
      'There is a post office, an inn, a library, a theater and a clinic to build, and the neighbors have begun to write.',
      'The Pattern Book has seven pages for Towns, and a retired captain has taken to your riverbank with opinions.',
      'Mended: Lodges that planted for ever, homes that burned two logs where one was due, and bread left to sit in the far granary.',
    ],
  },
  {
    date: '2026-12-19',
    lines: [
      'A new valley opens on your town, with my notes standing to one side of it rather than on top of it.',
      'The title shows the valley as the game draws it, by day or at dusk, whichever your clock says.',
      'Roofs have gone to the colors of real tile and slate, chimneys smoke when folk are home, and golden hour is golden.',
      'Books that belong together share a door, with tabs inside, and the little dot only counts what is new.',
      'The trade page and the evening edition speak in words where they used to recite figures.',
      'If something comes loose it says so plainly, and F8 sends the builders a note with a picture of what you are looking at.',
    ],
  },
];

/**
 * How many entries one note holds: a player back after a long while gets the latest, not the archive. Only the
 * newest is written out; the others are folded in the letter by their dates (`WhatsNewPanel`), so a week of
 * them is still one page.
 */
const MOST = 7;

/** The date of the newest entry this browser has read. */
const SEEN_KEY = 'qoti.whatsNew.seen';

/**
 * The entries to show, newest first. A first visit shows none (nothing is new to a new player);
 * a player who played before this note existed gets the newest one; otherwise everything newer
 * than the last one read, at most `MOST`.
 */
export function unreadNews(
  entries: readonly NewsEntry[],
  seen: string | null,
  returning: boolean,
): NewsEntry[] {
  if (seen === null) return returning ? entries.slice(0, 1) : [];
  const at = entries.findIndex((e) => e.date === seen);
  if (at === -1) return entries.filter((e) => e.date > seen).slice(0, MOST);
  return entries.slice(0, Math.min(at, MOST));
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** "December 19" from "2026-12-19". */
export function shortDay(date: string): string {
  const [, m, d] = date.split('-').map(Number);
  return `${MONTHS[(m ?? 1) - 1] ?? ''} ${d ?? ''}`.trim();
}

export function readSeen(): string | null {
  const v = readJson<unknown>(SEEN_KEY, null);
  return typeof v === 'string' ? v : null;
}

/** Marks everything up to the newest entry as read in this browser. */
export function markNewsRead(entries: readonly NewsEntry[] = WHATS_NEW): void {
  const newest = entries[0];
  if (newest) writeJson(SEEN_KEY, newest.date);
}
