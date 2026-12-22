// Playtest round five: "what is this building for?" in one line, for the Build picker's cards and
// the hover label. Built from the building's own data, so it never drifts from what it does.
import { content, type BuildingDef, type ProductionMethod } from '@qoti/content';
import { goodName } from './format';

function list(goods: readonly [string, number][]): string {
  const names = goods.map(([g]) => goodName(g).toLowerCase());
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

function methodLine(m: ProductionMethod): string | null {
  if (m.kind === 'plant') return 'Plants saplings beside the groves, so the foresters never run out';
  if (m.outputs.length === 0) return null;
  const out = list(m.outputs);
  switch (m.kind) {
    case 'fell':
      return `Cuts ${out} from grown trees within ${m.range ?? 8} tiles`;
    case 'farm':
      return `Grows ${out} in the fields painted around it, sown from spring to early summer`;
    case 'gather':
      return `Gathers ${out}`;
    default:
      if (m.inputs.some(([g]) => g === 'grain'))
        return `Makes ${out} from ${list(m.inputs)}, which first ripens in summer`;
      return m.inputs.length ? `Makes ${out} from ${list(m.inputs)}` : `Makes ${out}`;
  }
}

function placementLine(def: BuildingDef): string | null {
  for (const r of def.placement ?? []) {
    if (r.kind === 'deposit') return `Must sit on ${r.deposit}`;
    if (r.kind === 'waterEdge') return 'Must touch the water';
    if (r.kind === 'fertility') return `Wants soil of ${r.min} or better`;
    // The site rules of specialized buildings.
    if (r.kind === 'woods') return `Wants ${r.trees} grown trees within ${r.within} tiles`;
    if (r.kind === 'river') return "Wants its door on the river's edge";
    if (r.kind === 'openGround') return `Wants open ground, no building within ${r.clear} tiles`;
    if (r.kind === 'road')
      return r.roads ? 'Wants a lane or a street at the door' : 'Wants a road at the door';
    if (r.kind === 'valleyRoad') return `Wants to be within ${r.within} tiles of the valley road`;
  }
  return null;
}

/** Buildings whose data does not say what they do (yet). */
const WRITTEN: Record<string, string> = {
  'cart-shed': 'Keeps a cart and its pony for the long hauls across town',
  'river-dock': 'Boats come and go with goods from down the river',
  'bath-house': 'Hot water and gossip, in that order',
  'bell-tower': 'Rings everyone home when trouble comes',
  shed: 'Keeps a few odds and ends out of the rain',
  // The garden bed gives, it does not "look lived in" (docs/spec/12-hearth.md, The Pattern Book).
  'garden-bed': 'A raised bed by a door. Supper gets more interesting; it does not get bigger',
  'stone-bridge': 'A landmark by the water, built to be seen',
};

/** "the baker" or "the baker and the carpenter": trades a building enables, by name. */
function tradeList(ids: readonly string[]): string {
  const names = ids.map((id) => `a ${(content.tradeById.get(id)?.name ?? id).toLowerCase()}`);
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}`;
}

/**
 * One or two short sentences on what a building is for. A business (`trade` given) says what
 * its trade does; a business building without one is still finding its trade.
 */
export function buildingPurpose(def: BuildingDef, trade?: string): string {
  return purposeParts(def, trade).text;
}

/**
 * The purpose without the site rule, or null when the data says nothing and only a stock line
 * would be left. The inspector builds its "what it does" line on this.
 */
export function purposeCore(def: BuildingDef): string | null {
  const { core, stock } = purposeParts(def);
  return stock ? null : core;
}

/** What a store keeps and its porters carry. The Granary's food and the Storehouse's everything else read apart. */
function keepsLine(def: BuildingDef): string {
  const food = !def.stores || def.stores.includes('food');
  if (food && def.stores?.length === 1)
    return "Keeps the town's food, and no storehouse will; its porters bring it in and take it to the shops";
  return `Keeps ${food ? "the town's goods" : 'everything the town makes but its food'}; its porters carry them about`;
}

function purposeParts(def: BuildingDef, trade?: string): { text: string; core: string; stock: boolean } {
  const parts: string[] = [];
  const tradeDef = trade ? content.tradeById.get(trade) : undefined;
  if (tradeDef) {
    const text = `${tradeDef.blurb.replace(/\.$/, '')}.`;
    return { text, core: text, stock: false };
  }
  const written = WRITTEN[def.id];
  if (written) parts.push(written);
  if (def.housing) {
    const { households, residents } = def.housing;
    parts.push(
      households > 1
        ? `A home for ${households} households, ${residents} folk in all`
        : `A home for a household of up to ${residents}`,
    );
  }
  const methods = (def.methods ?? []).map(methodLine).filter((l): l is string => !!l);
  if (methods.length > 0)
    parts.push(
      methods
        .slice(0, 2)
        .map((l, i) => (i ? l[0]!.toLowerCase() + l.slice(1) : l))
        .join('; or '),
    );
  for (const c of def.coverage ?? []) {
    if (c.kind === 'water') parts.push(`Water for homes within ${c.radius} tiles`);
    else if (c.kind === 'food') parts.push(`Sells food to homes within ${c.radius} tiles`);
    else if (c.kind === 'logistics') parts.push(`${keepsLine(def)}, quickest within ${c.radius} tiles`);
    else if (c.kind === 'social') parts.push(`Somewhere to unwind for folk within ${c.radius} tiles`);
    else if (c.kind === 'health') parts.push(`Looks after the health of folk within ${c.radius} tiles`);
    else if (c.kind === 'education') parts.push(`Lessons for children within ${c.radius} tiles`);
  }
  if (def.enables?.length) {
    const room = def.capacity ? `, room for ${def.capacity}` : '';
    parts.push(`Lets ${tradeList(def.enables)} set up within ${def.reach ?? 24} tiles${room}`);
  }
  if (def.jobs?.role === 'builder') parts.push('Builders work from here: more hands, quicker sites');
  if (def.jobs?.role === 'porter' && !def.coverage?.some((c) => c.kind === 'logistics'))
    parts.push('Its hands carry goods around town');
  if (parts.length === 0 && def.storage) parts.push(`Keeps up to ${def.storage} goods`);
  if (parts.length === 0 && content.trades.some((t) => t.building === def.id))
    parts.push(`A ${def.name.toLowerCase()} still finding its trade`);
  if (parts.length === 0 && def.category === 'production') parts.push('A workplace still finding its work');
  let stock = false;
  if (parts.length === 0 && def.defense) {
    parts.push('Helps keep the valley safe');
    stock = true;
  }
  if (parts.length === 0) {
    parts.push('Makes the place look lived in');
    stock = true;
  }
  const core = `${parts.join('. ')}.`;
  const where = placementLine(def);
  if (where) parts.push(where);
  if (def.tags?.includes('soil') && !def.tags.includes('garden-bed'))
    parts.push('Grows anywhere, best on rich, dark soil');
  return { text: `${parts.join('. ')}.`, core, stock };
}

/** The purpose line by building id (and a business's trade), or null for an unknown id. */
export function purposeOf(id: string, trade?: string): string | null {
  const def = content.buildingById.get(id);
  return def ? buildingPurpose(def, trade) : null;
}

/** Playtest round five ("firewood: it's not clear"): where a good comes from and where it goes. */
export function goodPurpose(id: string): string {
  const name = goodName(id);
  const made: string[] = [];
  const used: string[] = [];
  for (const b of content.buildings) {
    if (b.grows && !b.grows.handPlaced) continue;
    for (const m of b.methods ?? []) {
      if (m.outputs.some(([g]) => g === id) && !made.includes(b.name)) made.push(b.name);
      if (m.inputs.some(([g]) => g === id) && !used.includes(b.name)) used.push(b.name);
    }
    if (b.cost?.goods?.some(([g]) => g === id) && !used.includes('building')) used.push('building');
  }
  // Businesses make and use goods by their trade.
  for (const t of content.trades) {
    if (t.makes === id && !made.includes(t.name)) made.push(t.name);
    if (t.from.includes(id) && !used.includes(t.name)) used.push(t.name);
  }
  const parts: string[] = [];
  if (made.length)
    parts.push(
      `made at ${made
        .slice(0, 3)
        .map((m) => `the ${m.toLowerCase()}`)
        .join(', ')}`,
    );
  if (content.goodById.get(id)?.family === 'food') parts.push('folk eat it');
  if (used.length) {
    const named = used.filter((u) => u !== 'building').map((u) => `the ${u.toLowerCase()}`);
    const goes = [...(used.includes('building') ? ['building'] : []), ...named.slice(0, 3)];
    parts.push(`goes into ${goes.join(', ')}`);
  }
  return parts.length ? `${name}: ${parts.join('; ')}.` : name;
}
