// Resident inspector detail: what they are doing and where, a mood breakdown in plain words,
// needs, friends, family, a short bio and their history. View code: nothing here feeds back.
import { residentMastery } from './masters';
import { hasTag } from '../state/zones';
import { content, handWords, riddleWords } from '@qoti/content';
import { DAYS_PER_YEAR, MAP_SIZE, NEED_IDS, TILE_FP } from '../constants';
import type { Building, EntityId, HistoryItem, Resident, ResidentDetail, WorldState } from '../contracts';
import { findById } from '../state/entities';
import { worldIndex } from '../state/worldIndex';
import { treeStage, TREE_MATURE } from '../map/layers';
import { modifierValue } from '../systems/residents/api';
import { describeHome } from '../systems/residents/desirability';
import { outOnErrand } from '../systems/riddle/override';
import { cheerfulFriendBonus, needPoints } from '../systems/residents/needs';
import { townEffect } from '../systems/effects/api';
import { marketOpen } from '../systems/market/api';
import { serviceNeedWords, weightsOf } from '../systems/services/weights';
import { tierProgress } from '../systems/tiers/api';
import { dayIndex } from '../systems/residents/time';
import { doorOf } from '../systems/residents/places';
import { keptInWhy } from '../systems/residents/evening';
import { gatheringDoing } from '../systems/gatherings/override';
import { nameOf, residentView, wishView } from './hamlet';
import { storyView } from './village';
import { residentEvening, roundStopViews } from './evenings';

function buildingName(b: Building | undefined): string {
  return (b && content.buildingById.get(b.def)?.name.toLowerCase()) ?? 'somewhere';
}

/** A workplace for the "at work" lines: a business goes by its trade, which never fits "at the ...". */
function workWords(state: WorldState, id: EntityId): { at: string; trade: string | null } {
  const b = findById(state.buildings, id);
  const t = b?.trade ? content.tradeById.get(b.trade) : undefined;
  return { at: buildingName(b), trade: t ? t.name.toLowerCase() : null };
}

function placeName(state: WorldState, id: EntityId): string {
  return buildingName(findById(state.buildings, id));
}

/** What a leisure spot is, from the feature they came for. */
function spotText(state: WorldState, feature: number, here: boolean): string {
  const x = feature % MAP_SIZE;
  const z = (feature - x) / MAP_SIZE;
  const decor = worldIndex(state)
    .decorGrid.near(x * TILE_FP + 128, z * TILE_FP + 128, 200)
    .sort((a, b) => a.id - b.id);
  for (const d of decor) {
    const tags = content.decorById.get(d.def)?.tags ?? [];
    if (tags.includes('bench') || tags.includes('seat'))
      return here ? 'Sitting on a bench' : 'Off to sit on a bench';
    if (tags.includes('birdbath'))
      return here ? 'Watching the birds at the birdbath' : 'Off to see the birds';
    if (tags.includes('flower')) return here ? 'Admiring the flowers' : 'Off to see the flowers';
    if (tags.includes('tree')) return here ? 'Resting under a tree' : 'Off to find some shade';
    if (tags.includes('hedge')) return here ? 'Inspecting a hedge' : 'Off to inspect a hedge';
    if (tags.includes('lantern')) return here ? 'Lingering by a lantern' : 'Off to the lanterns';
    if (tags.includes('mooring'))
      return here ? 'Watching the boats that are not there yet' : 'Off to the mooring';
  }
  const occupant = state.buildings.find((b) => doorOf(state, b.id) === feature);
  if (occupant) {
    const tags = content.buildingById.get(occupant.def)?.tags ?? [];
    if (tags.includes('well')) return here ? 'Chatting by the well' : 'Off to the well';
    if (tags.includes('market')) return here ? 'Browsing the market' : 'Off to the market';
    if (hasTag(occupant, 'baker'))
      return here ? 'Breathing in the bakery' : 'Following their nose to the bakery';
  }
  const tv = state.map.tree[feature] ?? 0;
  if (tv && treeStage(tv) >= TREE_MATURE) return here ? 'Resting under a tree' : 'Off to find a good tree';
  return here ? 'Enjoying the view of the water' : 'Off to the water';
}

function doingText(state: WorldState, r: Resident): string {
  const a = r.activity;
  const walking = !!r.move;
  // Out on the season's riddle, in the small hours: they are not saying.
  if (outOnErrand(state, r.id)) return riddleWords.doing[r.id % riddleWords.doing.length]!;
  switch (a.kind) {
    case 'arrive':
      return 'Arriving in the valley, with luggage';
    case 'home':
      // Kept in tonight while a raid's signs are out, and why.
      return keptInWhy(state, r) ?? 'At home';
    case 'sleep':
      return 'Asleep';
    case 'commute': {
      const w = workWords(state, a.to);
      return w.trade ? `On the way to work: ${w.trade}` : `On the way to work at the ${w.at}`;
    }
    case 'work': {
      const w = workWords(state, a.at);
      if (r.inside === a.at) return w.trade ? `At work: ${w.trade}` : `At work at the ${w.at}`;
      return w.trade ? `Heading back to work: ${w.trade}` : `Heading back to the ${w.at}`;
    }
    case 'shop': {
      if (a.carrying > 0 && r.carry) {
        const g = content.goods[r.carry[0]];
        return `Carrying ${r.carry[1]} ${g?.label ?? 'things'} home`;
      }
      return `Off to the ${placeName(state, a.outlet)} for groceries`;
    }
    case 'leisure':
      // A guest at a picnic or a tea party.
      return gatheringDoing(state, r) ?? spotText(state, a.tile, !walking);
    case 'visit': {
      const name = nameOf(state, a.friend) || 'a friend';
      return walking ? `On the way to see ${name}` : `Having tea with ${name}`;
    }
    case 'play':
      return 'Playing near home';
    case 'stroll':
      return r.species === 'hedgehog' ? 'Doing the evening rounds of the hedges' : 'Out for a stroll';
    case 'goHome':
      return 'Walking home';
    case 'stuck':
      return 'Lost, and too proud to ask';
    case 'leave':
      return 'Leaving the valley';
    case 'task': {
      if (r.carry)
        return `Carrying ${r.carry[1]} ${content.goods[r.carry[0]]?.label ?? 'things'} for the town`;
      return 'On an errand for the town';
    }
  }
}

const NEED_WORDS: readonly (readonly [min: number, text: string])[][] = [
  [
    [85, 'Fed well, with some variety'],
    [60, 'Fed, if a little plainly'],
    [35, 'Skipping the odd meal'],
    [0, 'Hungry, and saying so'],
  ],
  [
    [85, 'Water close by'],
    [50, 'A fair walk for water'],
    [0, 'Short of water'],
  ],
  // Shelter: see shelterText.
  [],
  [
    [85, 'Among friends'],
    [60, 'A friend or two'],
    [40, 'Still making friends'],
    [0, 'A bit lonely'],
  ],
  [
    [80, 'A lovely spot to live'],
    [55, 'A pleasant enough lane'],
    [35, 'Could do with some flowers'],
    [0, 'Rather drab, frankly'],
  ],
  // The basket, once the market is open.
  [
    [85, 'Has all the basket asks'],
    [60, 'Making do at the market'],
    [35, 'Going without a few things'],
    [0, 'The shelves keep letting them down'],
  ],
];

const SHELTER = (NEED_IDS as readonly string[]).indexOf('shelter');

const MODIFIER_TEXT: readonly (readonly [kind: string, text: string])[] = [
  ['wish-granted', 'Wish granted'],
  ['new-friend', 'Made a new friend'],
  ['fresh-start', 'New in town'],
  ['lean-times', 'Lean times'],
  ['lost', 'Got lost'],
  ['gathering', 'A lovely afternoon out'],
  ['meeting-lost', 'The meeting went the other way'],
  ['meeting-won', 'It went their way at the meeting'],
  ...handWords.moods,
  ...riddleWords.moods,
];

/**
 * Shelter climbs toward full a step an hour after a move and drains the same way after losing a
 * home, so its words follow whether the household has a door now, not the number alone (a family
 * a few hours into a new cottage used to read "No roof to speak of").
 */
function shelterText(housed: boolean, value: number): string {
  if (housed) return value >= 85 ? 'A roof of their own' : 'Settling into the new place';
  return value >= 50 ? 'Between homes for now' : 'No roof to speak of';
}

function needText(i: number, value: number, housed: boolean): string {
  if (i === SHELTER) return shelterText(housed, value);
  for (const [min, text] of NEED_WORDS[i] ?? serviceNeedWords(i)) if (value >= min) return text;
  return NEED_IDS[i] ?? 'need';
}

function modifierText(kind: string): string {
  for (const [k, text] of MODIFIER_TEXT) if (k === kind) return text;
  const words = kind.split('-').join(' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const ROLE_TEXT: Record<string, string> = {
  worker: 'Started work at the',
  builder: 'Started as a builder at the',
  porter: 'Started as a porter at the',
  vendor: 'Started minding the',
};

function historyText(state: WorldState, r: Resident, item: HistoryItem): string {
  const ref = item.ref ?? 0;
  switch (item.kind) {
    case 'arrived': {
      const h = findById(state.households, r.householdId);
      return h && h.members.length > 1 ? 'Arrived in the valley with the family' : 'Arrived in the valley';
    }
    case 'moved-in':
    case 'moved': {
      const b = findById(state.buildings, ref);
      const where = b ? describeHome(state, b) : 'a new home';
      return item.kind === 'moved' ? `Moved house to ${where}` : `Moved into ${where}`;
    }
    case 'job': {
      const b = findById(state.buildings, ref);
      if (!b) return 'Started a job somewhere that is no longer there';
      const role = content.buildingById.get(b.def)?.jobs?.role ?? 'worker';
      return `${ROLE_TEXT[role] ?? ROLE_TEXT.worker} ${buildingName(b)}`;
    }
    case 'job-lost':
      return 'Lost their job when the workplace came down';
    case 'friend':
    case 'friend-3':
    case 'friend-4':
    case 'friend-5': {
      const name = nameOf(state, ref) || 'a neighbor who has since moved away';
      const how =
        item.kind === 'friend-5'
          ? 'Became best friends with'
          : item.kind === 'friend-4'
            ? 'Became close friends with'
            : item.kind === 'friend-3'
              ? 'Became good friends with'
              : 'Became friends with';
      return `${how} ${name}`;
    }
    case 'stuck':
      return 'Got lost on the way somewhere and pretended otherwise';
    case 'grew-young':
      return 'Grew up a bit, and grew taller about it';
    case 'grew-adult':
      return 'Came of age';
    case 'grew-elder':
      return 'Became an elder, with opinions to match';
    // Life events.
    case 'couple':
      return `Became a couple with ${nameOf(state, ref) || 'someone who has since moved away'}`;
    case 'married':
      return `Married ${nameOf(state, ref) || 'their sweetheart'}`;
    case 'born':
      return `Born in ${state.settings.townName}`;
    case 'child':
      return `Welcomed a child, ${nameOf(state, ref) || 'now grown and gone'}`;
    case 'apprentice':
    case 'trained': {
      const b = findById(state.buildings, ref);
      const where = b ? buildingName(b) : 'a workshop';
      return item.kind === 'apprentice'
        ? `Began an apprenticeship at the ${where}`
        : `Finished an apprenticeship at the ${where}`;
    }
    case 'retired': {
      const b = findById(state.buildings, ref);
      return b ? `Retired from the ${buildingName(b)}` : 'Retired, with a cake';
    }
    case 'seaside':
      return 'Set off to live by the sea';
    default: {
      const words = item.kind.split('-').join(' ');
      return words.charAt(0).toUpperCase() + words.slice(1);
    }
  }
}

function bioText(r: Resident): string {
  // Story characters bring their own.
  const story = r.story ? content.storyById.get(r.story) : undefined;
  if (story) return story.character.bio;
  const sp = content.speciesById.get(r.species);
  const traits = r.traits.map((t) => {
    const def = content.traitById.get(t);
    return def ? (def.adjective ?? def.name.toLowerCase()) : t;
  });
  // The folk are people, so the opener reads "A cheerful, generous soul of the Riverfolk."
  const of = sp ? ` of the ${sp.plural}` : '';
  const who = `${traits.join(', ')} soul${of}`;
  const article = /^[aeiou]/.test(who) ? 'An' : 'A';
  const opener = traits.length > 0 ? `${article} ${who}.` : sp ? `One of the ${sp.plural}.` : 'A resident.';
  const bios = sp?.bios ?? [];
  const line = bios.length > 0 ? ` ${bios[r.look % bios.length]!.split('{name}').join(r.given)}` : '';
  return `${opener}${line}`;
}

export function residentDetail(state: WorldState, id: EntityId): ResidentDetail | null {
  const r = findById(state.residents, id);
  if (!r) return null;
  const h = findById(state.households, r.householdId);
  const ageDays = dayIndex(state.tick) - r.bornDay;
  const wish = r.wishId ? state.wishes.find((w) => w.id === r.wishId) : undefined;
  // Needs that weigh nothing yet (the tier needs, until C4A and C4C weigh them) stay out
  // of the inspector.
  // Weights by tier and stage, so Craftsfolk see their tavern and herbalist; C4A: the
  // goods need once the market is open.
  const market = marketOpen(state);
  const weights = weightsOf(r, market).w;
  const shown = NEED_IDS.map((_, i) => i).filter((i) => (weights[i] ?? 0) > 0);
  const housed = doorOf(state, h?.homeId ?? 0) >= 0;
  const moodLines: { label: string; value: number }[] = shown.map((i) => ({
    label: needText(i, r.needs[i] ?? 0, housed),
    value: Math.round(needPoints(r, i, market)),
  }));
  for (const t of r.traits) {
    const def = content.traitById.get(t);
    for (const [name, value] of def?.effects ?? []) {
      if (name === 'mood' && value) moodLines.push({ label: def!.name, value });
    }
  }
  const cheer = cheerfulFriendBonus(state, r);
  if (cheer) moodLines.push({ label: 'A cheerful friend', value: cheer });
  const ways = townEffect(state, 'mood');
  if (ways) moodLines.push({ label: 'How things are done here', value: ways });
  for (const m of r.modifiers) {
    const value = modifierValue(m, state.tick);
    if (value) moodLines.push({ label: modifierText(m.kind), value });
  }
  const detail: ResidentDetail = {
    r: residentView(state, r),
    mood: r.mood,
    needs: shown.map((i) => [NEED_IDS[i]!, r.needs[i] ?? 0]),
    moodLines,
    friends: r.friends
      .filter((f) => f.level > 0)
      .sort((a, b) => b.points - a.points || a.id - b.id)
      .map((f) => ({ id: f.id, name: nameOf(state, f.id), level: f.level })),
    householdMembers: (h?.members ?? [])
      .filter((m) => m !== r.id)
      .map((m) => ({ id: m, name: nameOf(state, m) })),
    doing: doingText(state, r),
    bio: bioText(r),
    history: r.history.map((item) => ({ ...item, text: historyText(state, r, item) })),
    age: { years: Math.max(0, Math.floor(ageDays / DAYS_PER_YEAR)), stage: r.stage },
  };
  if (wish) detail.wish = wishView(state, wish);
  addLives(state, r, detail);
  // Today's round and the evenings need, once they have had an evening.
  if (r.round?.length) {
    detail.round = roundStopViews(state, r);
    // A round planned on an earlier day is the last one they made, not today's (a porter at
    // 19:31 showed the stops of the night before as tonight's, "Seated." at 20:17).
    if (r.roundDay !== dayIndex(state.tick)) detail.roundEarlier = true;
  }
  const evening = residentEvening(r);
  if (evening) detail.evening = evening;
  // Working days by trade, mastery and an apprentice's master.
  Object.assign(detail, residentMastery(state, r));
  return detail;
}

/** Partner, parents, children, apprenticeship, retiring, story, savings. */
function addLives(state: WorldState, r: Resident, detail: ResidentDetail): void {
  if (r.partner) {
    detail.partner = { id: r.partner, name: nameOf(state, r.partner), married: (r.marriedDay ?? 0) > 0 };
  }
  if (r.parents?.length) detail.parents = r.parents.map((id) => ({ id, name: nameOf(state, id) }));
  const children = state.residents.filter((c) => c.parents?.includes(r.id));
  if (children.length > 0) detail.children = children.map((c) => ({ id: c.id, name: nameOf(state, c.id) }));
  if (r.apprentice) detail.apprenticeship = { ...r.apprentice };
  if (r.retired) detail.retired = true;
  const story = r.story ? state.stories.find((s) => s.arc === r.story) : undefined;
  if (story) detail.story = storyView(state, story);
  const h = findById(state.households, r.householdId);
  if (h?.savings) detail.savings = h.savings;
  // The next tier, how many days in a row the household has met it, and what is missing.
  const progress = h ? tierProgress(state, h) : null;
  if (progress) detail.tierProgress = progress;
}
