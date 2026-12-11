// P11G: the dogs and the wolf (moved here from kits/animals.ts, which keeps the farm animals and the
// shared helpers at its top).
import { BufferGeometry, Float32BufferAttribute, Uint8BufferAttribute } from 'three';
import { seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import {
  eye,
  FUR,
  hexOf,
  LIGHT,
  legPart,
  part,
  ss,
  unit,
  type AnimalArt,
  type AnimalLevel,
  type Tints,
} from './animals';

/** Parts joined in one geometry with the kit attributes (the rig's own are left behind). */
function join(parts: BufferGeometry[]): BufferGeometry {
  const g = new BufferGeometry();
  for (const [name, size] of [
    ['position', 3],
    ['normal', 3],
    ['color', 3],
    ['glow', 1],
  ] as const) {
    const data: number[] = [];
    for (const p of parts) for (const v of p.getAttribute(name).array) data.push(v);
    g.setAttribute(name, new Float32BufferAttribute(data, size));
  }
  const surface: number[] = [];
  for (const p of parts) for (const v of p.getAttribute('surface').array) surface.push(v);
  g.setAttribute('surface', new Uint8BufferAttribute(Uint8Array.from(surface), 1));
  return g;
}

/**
 * C5E: a wolf from the forest's edge, merged in one geometry (the agents layer trots it with its
 * instance matrix). Storybook, not menacing: a soft grey coat with a pale chest, a rounded muzzle,
 * pointed ears and a full brush of a tail. Facing +z, about 0.5 long, standing on y 0.
 */
export function wolfGeometry(variant = 0): BufferGeometry {
  const coats: [coat: number, pale: number, dark: number][] = [
    [0x8a8580, 0xd8d0c2, 0x45403b],
    [0x9a8a78, 0xe0d4c0, 0x4f4337],
    [0x6f6d6c, 0xc8c4bc, 0x34312f],
  ];
  const [coat, pale, dark] = coats[variant % coats.length]!;
  const rnd = seeded(variant * 53 + 5);
  const s = new ShapeBuilder();
  // Body and chest.
  s.blob(0, 0.2, -0.02, 0.085, 0.085, 0.19, coat, 1, rnd, 0.06, vary(coat, rnd, 0.4));
  s.blob(0, 0.2, 0.12, 0.075, 0.08, 0.07, pale, 0);
  // Head and muzzle, a little raised.
  s.blob(0, 0.3, 0.2, 0.06, 0.055, 0.06, coat, 1);
  s.blob(0, 0.28, 0.27, 0.03, 0.026, 0.045, pale, 0);
  s.blob(0, 0.288, 0.312, 0.012, 0.01, 0.009, dark, 0);
  for (const sx of [-1, 1]) {
    // Ears: two small pyramids.
    const bx = sx * 0.032;
    s.tri([bx - 0.016, 0.335, 0.2], [bx + 0.016, 0.335, 0.2], [bx, 0.385, 0.19], coat, [0, 0.2, 1]);
    s.tri([bx + 0.016, 0.335, 0.2], [bx - 0.016, 0.335, 0.2], [bx, 0.385, 0.19], dark, [0, 0.2, -1]);
    // Eyes: small dark dots.
    s.blob(sx * 0.024, 0.31, 0.25, 0.007, 0.008, 0.005, dark, 0);
  }
  // Tail: a full brush held low.
  s.blob(0, 0.17, -0.25, 0.04, 0.04, 0.09, coat, 0, rnd, 0.1);
  s.blob(0, 0.14, -0.32, 0.03, 0.03, 0.04, pale, 0);
  // Legs.
  for (const [x, z] of [
    [0.045, 0.1],
    [-0.045, 0.1],
    [0.045, -0.12],
    [-0.045, -0.12],
  ] as const) {
    s.cylinder(x, z, 0.016, 0.02, 0, 0.17, coat, 5);
    s.cylinder(x, z, 0.018, 0.016, 0, 0.025, dark, 5);
  }
  return s.build(false);
}

/**
 * P5E: a dog's parts, as the farm animals' plus a tail that wags about its root. The pets layer
 * trots, sits, flops and sleeps it with instance matrices: the body (rump down when sitting), the
 * head about the neck, one leg four times about its hip, the tail about `tailRoot`.
 */
export interface DogArt extends AnimalArt {
  tail: BufferGeometry;
  /** Where the tail joins the body. */
  tailRoot: V3;
  /** Its breed (0 terrier, 1 collie, 2 spaniel, 3 hound). */
  breed: number;
}

interface Breed {
  /** Body length, leg length and the body's half height, tiles. */
  len: number;
  leg: number;
  girth: number;
  head: number;
  snout: number;
  ears: 'prick' | 'flop' | 'long';
  tail: 'brush' | 'thin' | 'stub';
  /** Two coats: [coat, light (chest, muzzle), dark (saddle, ears, nose)]. */
  coats: [number, number, number][];
}

/** P5E: four village breeds, two coats each (DOG_VARIANTS in all). */
const BREEDS: Breed[] = [
  // A wiry little terrier, tan with a grizzled saddle, or all gray.
  {
    len: 0.2,
    leg: 0.075,
    girth: 0.042,
    head: 0.042,
    snout: 0.032,
    ears: 'prick',
    tail: 'stub',
    coats: [
      [0xc49a64, 0xe8d6b4, 0x5a4a3c],
      [0x9a948c, 0xd6d0c6, 0x4a4642],
    ],
  },
  // A sheepdog, black and white or red and white, with a full brush of a tail.
  {
    len: 0.27,
    leg: 0.1,
    girth: 0.05,
    head: 0.046,
    snout: 0.04,
    ears: 'prick',
    tail: 'brush',
    coats: [
      [0x2e2a28, 0xf3ecdc, 0x1e1a18],
      [0x9a5a34, 0xf3ecdc, 0x5a3420],
    ],
  },
  // A spaniel, liver and white or golden, ears down.
  {
    len: 0.23,
    leg: 0.085,
    girth: 0.048,
    head: 0.046,
    snout: 0.034,
    ears: 'flop',
    tail: 'thin',
    coats: [
      [0x7a4a30, 0xf1e8d8, 0x5a3424],
      [0xd9a860, 0xf3e4c4, 0x9a6a3a],
    ],
  },
  // A long-eared hound, tan with a white chest, or tricolor.
  {
    len: 0.26,
    leg: 0.105,
    girth: 0.044,
    head: 0.044,
    snout: 0.045,
    ears: 'long',
    tail: 'thin',
    coats: [
      [0xc08a4e, 0xf3ecdc, 0x7a5030],
      [0xb07a46, 0xf3ecdc, 0x2e2a28],
    ],
  },
];

/** P5E: how many dog looks there are (breeds times coats). */
export const DOG_VARIANTS = BREEDS.length * 2;

function dog(variant: number, level: AnimalLevel): DogArt {
  const breedIndex = Math.floor(variant / 2) % BREEDS.length;
  const br = BREEDS[breedIndex]!;
  const [coat, light, dark] = br.coats[variant % 2]!;
  const tints: Tints = { fur: coat, light };
  const DARK = hexOf(dark);
  const { len, leg, girth: g, head: hr, snout } = br;
  const by = leg + g * 0.95;
  const saddle = breedIndex === 0 || breedIndex === 3;
  const collie = breedIndex === 1;
  const body = part(level, tints, (b) => {
    b.loft({
      rings: [
        { p: [0, by + g * 0.1, -len * 0.53], rx: 0, ry: 0 },
        { p: [0, by + g * 0.08, -len * 0.44], rx: g * 0.72, ry: g * 0.78 },
        { p: [0, by, -len * 0.22], rx: g * 0.92, ry: g * 0.92 },
        { p: [0, by + g * 0.1, 0], rx: g * 0.84, ry: g * 0.84 },
        { p: [0, by - g * 0.06, len * 0.27], rx: g * 0.96, ry: g * 1.08 },
        { p: [0, by + g * 0.04, len * 0.44], rx: g * 0.78, ry: g * 0.92 },
        { p: [0, by + g * 0.16, len * 0.55], rx: 0, ry: 0 },
      ],
      seg: 9,
      tint: (n, p) => {
        // A pale chest and belly; a sheepdog's white ruff; a terrier's or a hound's darker saddle.
        const chest = ss(len * 0.2, len * 0.42, p[2]) * ss(0.35, -0.3, n[1]);
        const belly = ss(-0.45, -0.85, n[1]);
        const ruff = collie ? ss(len * 0.26, len * 0.36, p[2]) : 0;
        const back = saddle
          ? ss(0.25, 0.7, n[1]) * ss(len * 0.34, len * 0.2, Math.abs(p[2] + len * 0.05))
          : 0;
        return { t: Math.max(chest, belly, ruff), shade: 1 - 0.42 * back };
      },
    });
  });
  const hy = by + g * 1.7;
  const hz = len * 0.5 + hr * 0.45;
  const head = part(level, tints, (b, near) => {
    // The neck, up from the shoulders.
    b.loft({
      rings: [
        { p: [0, by + g * 0.35, len * 0.36], rx: g * 0.7, ry: g * 0.8 },
        { p: [0, by + g * 1.0, len * 0.47], rx: g * 0.6, ry: g * 0.68 },
        { p: [0, hy - hr * 0.2, hz - hr * 0.2], rx: hr * 0.72, ry: hr * 0.7 },
      ],
      seg: 8,
      tint: (n) => ({ t: collie ? 1 : ss(0.3, 0.8, n[2]) * ss(0.4, -0.2, n[1]) }),
    });
    // The skull and the muzzle, pale to the nose.
    b.loft({
      rings: [
        { p: [0, hy, hz - hr * 1.02], rx: 0, ry: 0 },
        { p: [0, hy, hz - hr * 0.72], rx: hr * 0.74, ry: hr * 0.7 },
        { p: [0, hy + hr * 0.02, hz], rx: hr, ry: hr * 0.95 },
        { p: [0, hy - hr * 0.14, hz + hr * 0.7], rx: hr * 0.68, ry: hr * 0.66 },
        { p: [0, hy - hr * 0.3, hz + hr * 0.72 + snout * 0.55], rx: hr * 0.47, ry: hr * 0.42 },
        { p: [0, hy - hr * 0.32, hz + hr * 0.7 + snout], rx: hr * 0.38, ry: hr * 0.34 },
        { p: [0, hy - hr * 0.32, hz + hr * 0.82 + snout], rx: 0, ry: 0 },
      ],
      seg: 9,
      tint: (n, p) => ({
        t: Math.max(
          ss(hz + hr * 0.55, hz + hr * 0.85, p[2]),
          // A sheepdog's blaze up the brow.
          collie ? ss(hr * 0.3, hr * 0.12, Math.abs(p[0])) * ss(0.1, 0.6, n[1] + n[2]) : 0,
        ),
      }),
    });
    const nose: V3 = [0, hy - hr * 0.2, hz + hr * 0.74 + snout];
    b.ellipsoid(nose, [hr * 0.2, hr * 0.17, hr * 0.16], 6, 3, () => hexOf(0x231c18));
    if (near)
      b.dome(
        [nose[0] + hr * 0.03, nose[1] + hr * 0.13, nose[2] + hr * 0.1],
        unit([0.1, 0.8, 0.55]),
        [1, 0, 0],
        hr * 0.08,
        hr * 0.05,
        hr * 0.015,
        6,
        1,
        hexOf(0x857770),
      );
    for (const s of [-1, 1]) {
      eye(b, near, [s * hr * 0.47, hy + hr * 0.24, hz + hr * 0.72], [s * 0.5, 0.3, 0.8], hr * 0.15);
      if (br.ears === 'prick') {
        b.tube(
          [
            [s * hr * 0.55, hy + hr * 0.55, hz - hr * 0.15],
            [s * hr * 0.66, hy + hr * 1.1, hz - hr * 0.2],
            [s * hr * 0.72, hy + hr * 1.5, hz - hr * 0.26],
          ],
          [hr * 0.36, hr * 0.26, 0],
          5,
          DARK,
        );
        if (near)
          b.tube(
            [
              [s * hr * 0.56, hy + hr * 0.68, hz + hr * 0.02],
              [s * hr * 0.68, hy + hr * 1.3, hz - hr * 0.12],
            ],
            [hr * 0.17, 0],
            4,
            hexOf(0xc99b8e),
          );
      } else {
        // An ear that hangs: a soft leaf down the side of the head.
        const long = br.ears === 'long' ? 1.5 : 1;
        b.loft({
          rings: [
            { p: [s * hr * 0.74, hy + hr * 0.6, hz - hr * 0.12], rx: hr * 0.26, ry: hr * 0.1 },
            { p: [s * hr * 1.04, hy + hr * 0.1, hz - hr * 0.1], rx: hr * 0.44, ry: hr * 0.14 },
            { p: [s * hr * 1.02, hy - hr * 0.55 * long, hz - hr * 0.02], rx: hr * 0.4, ry: hr * 0.13 },
            { p: [s * hr * 0.94, hy - hr * 0.98 * long, hz + hr * 0.04], rx: 0, ry: 0 },
          ],
          seg: 6,
          side: [0, 0, 1],
          face: () => DARK,
        });
      }
    }
  });
  const tail = part(level, tints, (b) => {
    if (br.tail === 'brush') {
      b.loft({
        rings: [
          { p: [0, 0, 0.004], rx: 0.011, ry: 0.012 },
          { p: [0, 0.012, -0.05], rx: 0.021, ry: 0.025 },
          { p: [0, -0.004, -0.098], rx: 0.017, ry: 0.019 },
          { p: [0, -0.014, -0.128], rx: 0, ry: 0 },
        ],
        seg: 7,
        tint: (_n, p) => ({ t: ss(-0.078, -0.104, p[2]) }),
      });
    } else if (br.tail === 'thin') {
      b.tube(
        [
          [0, -0.004, 0],
          [0, 0.05, -0.008],
          [0, 0.092, -0.002],
        ],
        [0.0105, 0.0075, 0.0045],
        5,
        (i) => (breedIndex === 3 && i === 1 ? LIGHT : FUR),
      );
      b.ellipsoid([0, 0.094, -0.002], [0.0055, 0.008, 0.0055], 5, 2, () => (breedIndex === 3 ? LIGHT : FUR));
    } else {
      b.tube(
        [
          [0, -0.004, 0],
          [0, 0.03, 0],
          [0, 0.05, 0],
        ],
        [0.012, 0.0095, 0],
        5,
        FUR,
      );
    }
  });
  const hipY = leg;
  const hx = g * 0.55;
  const hz2 = len * 0.33;
  return {
    body,
    head,
    leg: legPart(level, tints, leg, 0.011 + g * 0.07, light, true),
    tail,
    hips: [
      [hx, hipY, hz2],
      [-hx, hipY, hz2],
      [hx, hipY, -hz2],
      [-hx, hipY, -hz2],
    ],
    neck: [0, by + g * 0.8, len * 0.42],
    tailRoot: [0, by + g * 0.55, -len * 0.48],
    stride: len * 0.9,
    pace: 0.5,
    shadow: len * 0.6,
    breed: breedIndex,
  };
}

const dogs = new Map<string, DogArt>();

/** P5E: a dog's parts in one of its looks (0 to DOG_VARIANTS - 1) at a level (P6G), cached. */
export function dogArt(variant: number, level: AnimalLevel = 'far'): DogArt {
  const v = ((Math.floor(variant) % DOG_VARIANTS) + DOG_VARIANTS) % DOG_VARIANTS;
  const key = `${v}:${level}`;
  let a = dogs.get(key);
  if (!a) {
    a = dog(v, level);
    dogs.set(key, a);
  }
  return a;
}

/** P6G: a dog standing still, all its parts in one geometry (the gallery and portraits). */
export function standingDog(variant: number, level: AnimalLevel = 'far'): BufferGeometry {
  const a = dogArt(variant, level);
  const parts: BufferGeometry[] = [a.body.clone(), a.head.clone()];
  for (const [hx, hy, hz] of a.hips) parts.push(a.leg.clone().translate(hx, hy, hz));
  parts.push(a.tail.clone().translate(a.tailRoot[0], a.tailRoot[1], a.tailRoot[2]));
  const g = join(parts);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}
