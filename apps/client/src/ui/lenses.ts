// Lens toolbar registry: one line per lens, in alphabetical order. Each lens shows its own
// tools plus the shared ones; Tab switches lenses.
import type { Lens } from '@qoti/sim';
import type { Tool } from '../input/tool';

export interface LensDef {
  id: Lens;
  label: string;
  /** The lane's color, as the theme names it: it carries lettering. */
  accent: string;
  /** Its bright sister, for the ground under a pictogram. */
  bright: string;
  blurb: string;
}

// prettier-ignore
export const lenses: readonly LensDef[] = [
  { id: 'hearth', label: 'Hearth', accent: 'var(--hearth)', bright: 'var(--hearth-bright)', blurb: 'Homes, decor and nature' },
  { id: 'ledger', label: 'Ledger', accent: 'var(--ledger)', bright: 'var(--ledger-bright)', blurb: 'Roads, storage and trade' },
];

export function toolsForLens(tools: readonly Tool[], lens: Lens): Tool[] {
  return tools.filter((t) => t.lane === 'shared' || t.lane === lens);
}

/**
 * Overlay toggles in each lens's toolbar (render OverlayKind ids), alphabetical (by id, then
 * lens). Both lenses see the danger (Floodplain and Threat), as both see the Town.
 */
export interface OverlayDef {
  id: string;
  lens: Lens;
  label: string;
  icon: string;
  hint: string;
  /** Shown from the Village rank on (zones, lots, traffic and the like). */
  village?: boolean;
  /** Shown once the town is past the Old Age (the steam works smoke). */
  era?: true;
}

// prettier-ignore
export const overlays: readonly OverlayDef[] = [
  { id: 'bubbles', lens: 'hearth', label: 'Moods', icon: 'charm', hint: 'What everyone is thinking, give or take' },
  { id: 'charm', lens: 'hearth', label: 'Charm', icon: 'charm', hint: 'Where the valley feels lovely, and where it could' },
  { id: 'coverage', lens: 'ledger', label: 'Wells', icon: 'coverage', hint: 'Which homes a well reaches' },
  { id: 'floodplain', lens: 'hearth', label: 'Floodplain', icon: 'floodplain', hint: 'Low ground the river claims in a flood, green where reeds, ponds and hedges would keep it off' },
  { id: 'floodplain', lens: 'ledger', label: 'Floodplain', icon: 'floodplain', hint: 'Low ground the river claims in a flood, green where reeds, ponds and hedges would keep it off' },
  { id: 'flows', lens: 'ledger', label: 'Flows', icon: 'flows', hint: 'Where the porters carry things' },
  { id: 'habitats', lens: 'hearth', label: 'Habitats', icon: 'habitats', hint: 'Where the wild things like to be, each habitat in its own color' },
  { id: 'land', lens: 'ledger', label: 'Land value', icon: 'land', hint: 'Which lots folk would most like to live on', village: true },
  { id: 'needs', lens: 'ledger', label: 'Needs', icon: 'needs', hint: 'How content each home is, ringed by its tier', village: true },
  { id: 'resources', lens: 'ledger', label: 'Soil and stone', icon: 'soilstone', hint: 'Rich soil, clay and stone across the valley' },
  { id: 'smoke', lens: 'hearth', label: 'Smoke', icon: 'smoke', hint: "Where the works' smoke drifts today, and which way the wind is taking it", village: true, era: true },
  { id: 'smoke', lens: 'ledger', label: 'Smoke', icon: 'smoke', hint: "Where the works' smoke drifts today, and which way the wind is taking it", village: true, era: true },
  { id: 'status', lens: 'ledger', label: 'Status', icon: 'status', hint: 'Buildings that want attention' },
  { id: 'threat', lens: 'hearth', label: 'Threat', icon: 'threat', hint: 'Pale blue where the town has eyes tonight, deep blue what the Watch can see, orange where trouble is expected from' },
  { id: 'threat', lens: 'ledger', label: 'Threat', icon: 'threat', hint: 'Pale blue where the town has eyes tonight, deep blue what the Watch can see, orange where trouble is expected from' },
  { id: 'town', lens: 'hearth', label: 'Town', icon: 'town', hint: 'Where folk go of an evening, and where the goods go by day' },
  { id: 'town', lens: 'ledger', label: 'Town', icon: 'town', hint: 'Where the goods go by day, and who walks past the stalls at dusk' },
  { id: 'traffic', lens: 'ledger', label: 'Traffic', icon: 'traffic', hint: 'Where the carts crowd the roads', village: true },
  { id: 'warmth', lens: 'hearth', label: 'Warmth', icon: 'warmth', hint: 'Homes with someone cold in them, in blue' },
  { id: 'zones', lens: 'ledger', label: 'Zones', icon: 'zones', hint: 'Zoned land and the lots cut from it', village: true },
];
