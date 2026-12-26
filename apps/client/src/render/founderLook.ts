// The two of you as people (docs/spec/23-two-at-the-table.md, 3): made of the residents' own kit, in a long
// coat, boots and a hat, with a scarf in your seat's color and a lantern each. Hair and skin come of the
// name you gave yourself, so you look the same every evening and on both screens; nothing else is guessed
// from it.
import {
  HAIR_COLORS,
  headMatrix,
  headSwitches,
  hatMatrix,
  packFur,
  packScale,
  packShape,
  residentLook,
  ridesHead,
  SKIN_TONES,
  type ExtraKind,
  type HairStyle,
} from '@qoti/art';
import type { Matrix4 } from 'three';
import { Color } from 'three';

/** A dressed figure, packed once for drawing. */
export interface FigureLook {
  cloth: Color;
  bodySkin: number;
  bodyLegs: number;
  skinTint: number;
  hairTint: number;
  headColor: Color;
  headAt: Matrix4;
  hatAt: Matrix4;
  headPack: number;
  shapePack: number;
  hatPack: number;
  hairStyle: HairStyle;
  scale: [number, number, number];
  extras: { kind: ExtraKind; color: Color; head: boolean }[];
  seed: number;
}

/**
 * Coats two people would wear for the evening air. The scarf is the thing: a warm one is worn over a cool
 * coat and a cool one over a warm coat, so that it can be told from the other end of the street, and the two
 * of you never have the same coat.
 */
const COOL_COATS = [0x35566b, 0x3f5b4b] as const;
const WARM_COATS = [0x8d4f3c, 0x9a7650] as const;

/** Whether a color is on the warm side: more red in it than blue. */
export function isWarm(color: number): boolean {
  return ((color >> 16) & 255) > (color & 255);
}
const HATS: readonly ExtraKind[] = ['hat:felt', 'hat:knit'];
const HAT_COLORS = [0x5a4630, 0xcfc2a4] as const;
/** In the rain, a yellow oilskin hat for the one whose own is wool. */
const OILSKIN = 0xd9a83a;
const TROUSERS = [0x4a4038, 0x3c3a3f] as const;
const STYLES: readonly HairStyle[] = ['bob', 'curls', 'crop', 'part'];

function hashOf(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** How a seat looks out of doors: its coat and hat by which of the two it is, its scarf in its own color. */
export function founderLook(
  seat: number,
  name: string,
  color: number,
  winter: boolean,
  raining = false,
): FigureLook {
  const n = hashOf(`${name.toLowerCase()}:${seat}`);
  const which = seat % 2;
  const coat = (isWarm(color) ? COOL_COATS : WARM_COATS)[which]!;
  const look = residentLook({ species: 'rabbit', look: (n % 9973) + 1, stage: 'adult', id: (n % 997) + 1 });
  const skin = SKIN_TONES[n % SKIN_TONES.length]!;
  const hair = HAIR_COLORS[(n >>> 5) % HAIR_COLORS.length]!;
  const hairStyle = STYLES[(n >>> 9) % STYLES.length]!;
  // (Bare lipped, and never out without a hat; a bob goes with a woman's face.)
  const [beard, mustache, crown] = headSwitches('none', false, hairStyle === 'bob', true);
  const extras: { kind: ExtraKind; color: number }[] = [
    { kind: 'coat', color: coat },
    { kind: 'longscarf', color },
    winter
      ? { kind: 'hat:knit', color: HAT_COLORS[which]! }
      : raining && which === 1
        ? { kind: 'hat:souwester', color: OILSKIN }
        : { kind: HATS[which]!, color: HAT_COLORS[which]! },
    { kind: 'lantern', color: 0x3b3229 },
  ];
  return {
    cloth: new Color(coat),
    bodySkin: packFur(new Color(skin), true),
    bodyLegs: packFur(new Color(TROUSERS[which]!), false),
    skinTint: packFur(new Color(skin)),
    hairTint: packFur(new Color(hair)),
    headColor: new Color(beard, mustache, crown),
    headAt: headMatrix(look),
    hatAt: hatMatrix(look),
    headPack: packScale(look.headScale),
    hatPack: packScale(look.hatScale),
    // (In trousers, whoever they were made from.)
    shapePack: packShape({ ...look.shape, skirt: 0 }),
    hairStyle,
    scale: look.scale,
    extras: extras.map((x) => ({ kind: x.kind, color: new Color(x.color), head: ridesHead(x.kind) })),
    seed: (n % 400) / 10,
  };
}
