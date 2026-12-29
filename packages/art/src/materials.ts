import { PANE_FRAGMENT, PANE_FRAGMENT_HEAD, PANE_PLAIN_VERTEX, PANE_VERTEX, PANE_VERTEX_HEAD } from './panes';
import { TAILOR_FRAGMENT, TAILOR_VERTEX, TAILOR_VERTEX_HEAD } from './tailor';
import {
  Color,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshStandardMaterial,
  Vector2,
  Vector3,
  type Material,
  Vector4,
  type DataArrayTexture,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { palette, palette2 } from './palette';
import {
  COAT,
  NOISE_LAYER,
  NOISE_SCALE,
  ROOM_LAYER,
  ROOM_LAYERS,
  SURFACE,
  SURFACE_LAYERS,
  SURFACES,
  WARM_SURFACE,
} from './surface';
import { RELIEF } from './patterns';
import { AGE_STEP } from './surface';
import {
  FACE,
  FIGURE,
  HAT_SEAT_AT,
  HEAD_CZ,
  HEAD_FOLD,
  HEM_LINE,
  RIG,
  RIG_PIVOTS,
  SPINE_BAND,
  LIMB_SPAN,
  SPINE_PIVOT,
} from './rig';
import { GESTURE_LEFT, HELD, IN_POCKET, PROPPED, SAID, SEAT_SINK, SEATS, type HeldPose } from './armPoses';
import { FIGURE_SHAPE, shapeGlsl } from './figureShape';
import { FOLD_GLSL, HEM, hemGlsl, SKIRT_BAND } from './hem';
import { handGlsl } from './hands';
import { expressionGlsl } from './expressions';
import { FACE_MOVE, HATTED } from './facePaint';
import { sleepLegsGlsl, taskBeatGlsl, taskGlsl, TURN_HIPS } from './tasks';
import {
  ARM_FULL,
  ARM_UP,
  armGlsl,
  BOW_HIPS,
  STAND_HIP,
  WALK,
  walkFootGlsl,
  walkGlsl,
  walkGlslConsts,
  walkHipsGlsl,
  workGlsl,
} from './walk';
import { WAY_ROWS, WAY_STRIDE } from './ways';

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

/**
 * Hooks on the shared kit material: season tint, snow cover and wind sway. The lean kit
 * material draws them (the client sets them from the world env each season; C5E builds on them).
 */
export interface KitMaterialHooks {
  season: Season;
  /** 0 to 1; snow cover on upward faces. */
  snow: number;
  /** Wind sway strength for foliage. */
  sway: number;
}

/** The shared kit material: vertex colors, matte, with season, snow and sway hooks. */
export function createKitMaterial(): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
  const hooks: KitMaterialHooks = { season: 'spring', snow: 0, sway: 0 };
  m.userData.kitHooks = hooks;
  // Window glass carries its window's code where other faces have a color (panes.ts): plain glass here.
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <color_vertex>',
      `#include <color_vertex>\n${PANE_PLAIN_VERTEX}`,
    );
  };
  m.customProgramCacheKey = () => 'qoti-standard-kit';
  return m;
}

/**
 * Updates the hooks. On a lean kit material (`createLeanKitMaterial`) they set its uniforms:
 * the season tint, snow cover and sway strength. On the old standard material they are only
 * stored, as before.
 */
export function setKitMaterialHooks(m: Material, hooks: Partial<KitMaterialHooks>): void {
  const cur = (m.userData.kitHooks as KitMaterialHooks | undefined) ?? {
    season: 'spring',
    snow: 0,
    sway: 0,
  };
  const next: KitMaterialHooks = { ...cur, ...hooks };
  m.userData.kitHooks = next;
  const u = m.userData.kitUniforms as KitSurfaceUniforms | undefined;
  if (!u) return;
  u.uSeasonTint.value.setHex(SEASON_LOOK[next.season].tint);
  u.uSnow.value = next.snow;
  u.uSway.value = next.sway;
}

/**
 * The emissive variant for glowing pieces (window panes, lantern flames). `night` 0 to 1 sets the
 * strength; at 0 it looks like the plain kit material.
 */
export function createEmissiveKitMaterial(night = 1): MeshStandardMaterial {
  const m = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.6,
    metalness: 0,
    emissive: new Color(palette.window),
    emissiveIntensity: 1.6 * night,
  });
  m.userData.kitHooks = { season: 'spring', snow: 0, sway: 0 } satisfies KitMaterialHooks;
  return m;
}

/**
 * The resident material. Vertex colors plus two per-vertex channels from rig.ts: `paint`
 * picks a tint (instance color for clothes, `iFur`'s two packed tints for skin and for hair or the
 * legs' cloth, P9E), and `rig` swings arms, legs, a braid and a hem about fixed pivots from the per-instance `iMotion` (anim, walk phase, seed,
 * and C4E the arm held out to a partner's hand, 0 for none) and the shared `uTime` uniform (seconds, in `material.userData.time`). Anim numbers follow
 * AgentAnim: 0 idle, 1 walk, 2 carry, 3 hop, 4 work. Body bob and squash live in the instance
 * matrix, so carried bundles can share them.
 */
/**
 * Motions the client derives for residents on top of the sim's AgentAnim (0 to 7; values
 * below 16 belong to the sim), written to the same iMotion.x: chatting, waving while walking,
 * waving while standing, sitting on a bench.
 */
export const MOTION = {
  talk: 16,
  wave: 17,
  waveStill: 18,
  sit: 19,
  dance: 20,
  clap: 21,
  play: 22,
  /** Both hands up and forward (pegging out laundry), the head tipped up. */
  reach: 23,
  /** A throw over the shoulder with the right hand (a ball, a snowball), once a cycle. */
  throw: 24,
  /** Skipping: the hands low at the sides turning a rope, the feet tucked on each jump. */
  skip: 25,
  /** A pipe: the right hand comes up to the mouth now and then. */
  puff: 26,
  /** Turning a long rope with the right hand, a big circle once a cycle. */
  turn: 27,
  /** Both hands in front of the chest, holding something (a ball, a newspaper) or ready to catch. */
  hold: 28,
  /**
   * Standing at ease, the pose a walk settles into: the phase is the weight (-1 on the right
   * leg to 1 on the left, the other knee easy), the kind a small act (`STAND`), and `Gait.damp` how
   * far through the act the figure is (0 to 1). Talking and the standing wave read the weight too.
   */
  stand: 29,
  /**
   * A thing done with the hands, standing (fishing, the well, the woodpile, the fields, a fire):
   * the kind is a `TASK` (tasks.ts), whose table the rig and the client both read; the stroke runs on the
   * clock and the figure's seed, or, for a driven one, the phase is how far through it the figure is.
   */
  task: 30,
  /**
   * Asleep out of doors: the kind is 0 sat on the ground with the back against a trunk, the legs
   * out and the chin down (the hat's brim over the eyes), or 1 flat on the grass. The client lays the
   * body back (`poseBody`) and the staged pose lifts it onto the ground.
   */
  sleep: 31,
} as const;

/** `MOTION.sleep`'s kinds. */
export const SLEEP = { trunk: 0, flat: 1 } as const;

/**
 * Seated (`MOTION.sit`), the kind for a hand to the mouth at a person's pace: a crust or a cup
 * (the prop says which), as the pipe comes up but slower and with a pause.
 */
export const SIT_MOUTH = 3;

/**
 * A greeting on a walk (`MOTION.wave`), on top of its `WALK_HELD` kind: `4 * GREET.hat` a hand to
 * the hat's brim, raised a touch from the elbow, with a small nod; `4 * GREET.nod` a nod for a bare
 * head, the arms walking on.
 */
export const GREET = { wave: 0, hat: 1, nod: 2 } as const;

/**
 * What a figure standing at ease (`MOTION.stand`) does with its hands and head, the motion's
 * kind: nothing, a look round, hands on hips, a stretch, a glance at the sky with a hand to the brow,
 * a hand to the hat, a wave from the elbow.
 */
export const STAND = { still: 0, look: 1, hips: 2, stretch: 3, sky: 4, hat: 5, wave: 6 } as const;
export type StandAct = (typeof STAND)[keyof typeof STAND];

/**
 * While walking (`AgentAnim.walk`, `carry` and the walking wave) the motion's kind says which
 * hands are full, so that arm keeps still instead of swinging what it holds: 1 the left (a staff), 2
 * the right (a lantern, a broom, a can), 3 both.
 */
export const WALK_HELD = { none: 0, left: 1, right: 2, both: 3 } as const;

/**
 * Seated (`MOTION.sit`), the kind is what the hands do (0 nothing, 1 a newspaper, 2 a pipe), plus
 * this for a seat on the ground: the knees come up and the soles rest on it, instead of the shins
 * hanging from a bench.
 */
export const SIT_GROUND = 4;

/**
 * How somebody sits, the phase of `MOTION.sit` (the client chooses, by who it is and what they wear): on a bench, with
 * the hands on the thighs, leaning back, the elbows on the knees, the ankles crossed and the hands in the lap, or (a
 * child) the feet swinging and the hands on the edge; on the ground, hugging the knees, the legs out in front and
 * leaning back on the hands, cross-legged, or (in a skirt) the legs folded to the right and the left hand on the grass, or
 * to the left and the right hand on it.
 */
export const SEATED = { plain: 0, back: 1, elbows: 2, ankles: 3, swing: 4 } as const;
export const SEATED_LOW = { knees: 0, out: 1, crossed: 2, side: 3, left: 4 } as const;
export type Seated = (typeof SEATED)[keyof typeof SEATED] | (typeof SEATED_LOW)[keyof typeof SEATED_LOW];

/**
 * Holding (`MOTION.hold`), the kind is what is held: 0 something carried low on both palms (a
 * plank, a post, a catch), 1 a paper held up open by its edges (as the seated reader holds it).
 */
export const HOLD_PAPER = 1;

/**
 * How somebody dances (`MOTION.dance`'s kind): a jig of their own; hands joined with the neighbor on either side
 * (`HELD.ring`), raised over the head by the gait's `damp`, 0 to 1 (`HELD.ringUp`); or a maypole's ribbon held up in
 * the right hand (`HELD.ribbon`).
 */
export const DANCE = { jig: 0, ring: 1, ribbon: 2 } as const;

/**
 * What `iMotion.w` holds of a hand held out to a partner (1 the left, 2 the right): its number with the partner's in it,
 * and up to a half less the less far it has got (0 to 1).
 */
export function partnerHand(hand: 1 | 2, grasp = 1): number {
  return hand - 0.49 * (1 - Math.min(1, Math.max(0, grasp)));
}

/**
 * The arm held up (the right one) when `iMotion.w`'s hold value is this: an umbrella's handle,
 * held still over the head while walking or standing. Couples' hands are 1 and 2.
 */
export const HOLD_UP = 3;

/**
 * P9E0: a figure's gait, the resident material's per-instance `iGait` (vec4). All zeros (GAIT_NONE)
 * is the plain walk, so a mesh that never writes it moves as it always did.
 */
export interface Gait {
  /** 0 the full walk cycle, 1 none: no limb swing, knee or elbow flex or head nod from walking. */
  damp: number;
  /** The walk's swings are times 1 + stride (about -0.25 to 0.3). */
  stride: number;
  /** -1 to 1: below 0 stoops the head and the free arms forward a little, above 0 stands tall. */
  posture: number;
  /**
   * The head's turn on the neck, radians (within 1.9 either way; positive to the figure's
   * left), added to whatever the motion does with the head: a look ahead into a turn. 0 when left out.
   */
  head?: number;
  /**
   * The free arms' swing, as an offset in eighths (-0.5 a tight swing to 0.5 a loose one; the
   * walk's arm swing is times 1 + arms). 0 when left out.
   */
  arms?: number;
  /** A way of carrying the arms (`MANNER`) standing and walking, and how far into it they are (0 to 1). */
  manner?: Manner;
  settled?: number;
  /** The way they walk (`WAY` in ways.ts), theirs for life; the plain walk when left out. */
  way?: number;
  /**
   * Waving or greeting on the walk, how far the hand is on its way up to it; carrying, how far the arms are round the load
   * (0 to 1). All the way when left out.
   */
  raised?: number;
  /**
   * On the way into a motion that is not the gait's, or out of it (`damp`): the leg they stand on beside it, 1 the left
   * and -1 the right. Both when 0 or left out.
   */
  from?: 1 | -1 | 0;
}
/**
 * How somebody carries their arms when they are their own: free, behind the back, a hand in a pocket or both, folded,
 * clasped before them, a hand on the hip. The client chooses one that suits (who it is, what they wear and hold) and
 * eases it in and out (`Gait.settled`); the rig draws it standing at ease, talking and walking.
 */
export const MANNER = {
  free: 0,
  behind: 1,
  pocketL: 2,
  pocketR: 3,
  pockets: 4,
  folded: 5,
  clasped: 6,
  hipL: 7,
  hipR: 8,
} as const;
export type Manner = (typeof MANNER)[keyof typeof MANNER];
export const GAIT_NONE: Readonly<Gait> = Object.freeze({ damp: 0, stride: 0, posture: 0 });
/** P9E0: the instance attribute's name and size. */
export const GAIT_ATTRIBUTE = 'iGait';
export const GAIT_SIZE = 4;

/**
 * What `iGait.w` holds: the head's turn (radians, kept within 1.9) plus four times the arm
 * swing's offset counted in eighths, 32 of those for each `MANNER`, and 16 of those for each fifteenth of the way a
 * hand is up to a wave. The shader takes them apart again (`floor((w + 2) / 4)`); zero is no turn, the plain swing and
 * free arms.
 */
export function packGaitAux(head = 0, arms = 0, manner: Manner = MANNER.free, raised = 0): number {
  const eighths = Math.round(Math.min(0.5, Math.max(-0.5, arms)) * 8);
  const up = raised > 0 ? Math.min(15, Math.max(1, Math.round(raised * 15))) : 0;
  return (eighths + 32 * (manner + 16 * up)) * 4 + Math.min(1.9, Math.max(-1.9, head));
}
/**
 * What `iGait.z` holds: the posture (-1 to 1) plus four times how far into its manner the figure is, in 63rds, and 64
 * of those for each way of walking (`WAY`).
 */
export function packPosture(posture = 0, settled = 0, way = 0): number {
  const steps = Math.round(Math.min(1, Math.max(0, settled)) * 63) + 64 * way;
  return steps * 4 + Math.min(1, Math.max(-1, posture));
}

/**
 * P9E0: a tint as the resident material's `iFur` reads it: its sRGB hex as a float (exact, below
 * 2^24). `iFur` (vec2) holds the two tints (once the main fur and the light fur; the name stays, other
 * code reads it); it replaced the two vec3 `iFur` and `iFur2`
 * so that the near material, with `grow`, `surface` and `iGait`, stays within 16 vertex attributes.
 */
export const FUR_ATTRIBUTE = 'iFur';
/**
 * `iFur` is a vec4 (still one attribute slot): x and y the two tints, z and w the scale the
 * instance matrix gives a head about the neck and a hat about its seat on that (`packScale` of a
 * look's `headScale` and `hatScale`; 0 where there is none: a body, a thing in a hand). The spine
 * reads them to carry a head with the neck it sits on. A buffer of two numbers an instance still
 * draws (the GPU reads z as 0 and w as 1: none).
 */
export const FUR_SIZE = 4;

/** A scale as one exact float for `iFur.z` or `.w`: eight bits an axis, 0.5 to 2.49 in steps of 1/128. */
export function packScale(s: readonly [number, number, number]): number {
  const q = (v: number): number => Math.min(255, Math.max(0, Math.round((v - 0.5) * 128)));
  return q(s[0]) + q(s[1]) * 256 + q(s[2]) * 65536;
}

/** The scale the shader reads back from a `packScale` value (below 1.5: none). */
export function unpackScale(v: number): [number, number, number] {
  if (v < 1.5) return [1, 1, 1];
  const z = Math.floor(v / 65536);
  const y = Math.floor((v - z * 65536) / 256);
  return [(v - z * 65536 - y * 256) / 128 + 0.5, y / 128 + 0.5, z / 128 + 0.5];
}

/**
 * The breath of a figure standing still, figure units: how far the shoulders and the head rise,
 * how much the chest swells forward (as a share of its depth from the back), and where the back is.
 */
export const BREATH = { rise: 0.0011, swell: 0.055, back: 0.013 } as const;
/**
 * The two tints are skin (x) and, on a head, hair or, on a body, the legs' cloth (y). `flag`
 * sets the tint's switch (its sign, the color is unchanged): on a body's skin, long sleeves instead
 * of rolled ones (PAINT.sleeve); on its legs' cloth, a waistcoat cut from it (PAINT.vest).
 */
export function packFur(c: Color, flag = false): number {
  const h = c.getHex();
  return flag ? -(h + 1) : h;
}

/** A color's sRGB hex at four bits a channel (0xrgb), each channel rounded to the nearest sixteenth. */
function hex12(c: Color): number {
  const h = c.getHex();
  const nib = (v: number): number => Math.round((v & 255) / 17);
  return (nib(h >> 16) << 8) | (nib(h >> 8) << 4) | nib(h);
}

/**
 * The far figure's second tint (`iFur.y`): its hair and its legs' cloth in one exact float,
 * twelve bits each (PAINT.hairFar, PAINT.legsFar). A far figure is one instance of one mesh, head and
 * all, and this is how it keeps the trousers or the skirt it wears up close.
 */
export function packFurPair(hair: Color, legs: Color): number {
  return hex12(hair) * 4096 + hex12(legs);
}

/** The two colors of a `packFurPair` value as sRGB hexes (what the shader draws), for tests and stills. */
export function unpackFurPair(v: number): [hair: number, legs: number] {
  const wide = (h: number): number =>
    (((h >> 8) & 15) * 17 * 65536) | ((((h >> 4) & 15) * 17) << 8) | ((h & 15) * 17);
  return [wide(Math.floor(v / 4096)), wide(v % 4096)];
}

/** P9E0: writes a gait into an `iGait` array at instance `i`. W is the head and arms, packed (`packGaitAux`). */
export function writeGait(out: Float32Array, i: number, gait: Readonly<Gait> = GAIT_NONE): void {
  out[i * 4] = gait.damp + (gait.from ? (gait.from > 0 ? 2 : 4) : 0);
  out[i * 4 + 1] = gait.stride;
  const manner = gait.settled ? gait.manner : undefined;
  out[i * 4 + 2] =
    manner || gait.way ? packPosture(gait.posture, manner ? gait.settled : 0, gait.way) : gait.posture;
  out[i * 4 + 3] =
    gait.head || gait.arms || manner || gait.raised
      ? packGaitAux(gait.head, gait.arms, manner ?? MANNER.free, gait.raised)
      : 0;
}

/** A figure's ink edge is whole to this many tiles from the eye, and gone at the second. */
const FIGURE_INK_NEAR = 12;
const FIGURE_INK_GONE = 34;
/** The light folk take over the lane's, by day. */
const FIGURE_LIFT = 1.14;

/**
 * The resident's rim of lamplight, added after the kit's plain lamplight read. Needs the
 * `vQWNor`, `vQWPos`, `uLampNight` and `qLamp` that `patchKitShader` adds with a lamp.
 */
const RESIDENT_RIM_FRAGMENT = /* glsl */ `
{
  vec3 qn = normalize(vQWNor);
  vec3 qv = normalize(cameraPosition - vQWPos);
  float qRim = 1.0 - clamp(dot(qn, qv), 0.0, 1.0);
  qRim *= qRim;
  totalEmissiveRadiance += diffuseColor.rgb * qLamp(vQWPos.xz + qn.xz * 0.3, 0.0) * (uLampNight * uLampNight) * (2.2 * qRim);
}`;

/** The ways of walking as the rig reads them (`WAY_ROWS`), one value for every resident material. */
const WAY_UNIFORM = { value: WAY_ROWS.map((r) => new Vector4(r[0], r[1], r[2], r[3])) };

/** How hard the pen is pressed on figures, 0 (put down) to 1: the client's Ink lines setting. */
export const FIGURE_INK = { value: 1 };

/**
 * What moves stands off the ground it moves over. The world's pen lines are drawn from the still
 * frame's depth, and folk and beasts walk over that frame, so a figure draws its own: a line about a
 * pixel wide where its surface turns away (the distance to the silhouette is half of facing over its
 * slope), gone by the distance at which a limb is only a few pixels across and a line would be all
 * there was of it. By day a figure can also take a little more light than the lane (`lift`), as a
 * painter would give it.
 */
const figureEdge = (lift: number, pen = ''): string => /* glsl */ `
{
  vec3 qToEye = cameraPosition - vQWPos;
  float qFacing = abs(dot(normalize(vQWNor), normalize(qToEye)));
  float qEdge = 0.5 * qFacing / max(fwidth(qFacing), 1e-4);
#ifdef Q_COATS
  // Hair, wool and feathers fray the line (coatPaint.ts).
  qEdge -= qCoatTick;
#endif
  float qNear = 1.0 - smoothstep(${FIGURE_INK_NEAR.toFixed(1)}, ${FIGURE_INK_GONE.toFixed(1)}, length(qToEye));
  outgoingLight *= mix(${lift.toFixed(2)}, 1.0, uLampNight);
  float qInk = (1.0 - smoothstep(0.45, 1.35, qEdge)) * qNear * uFigureInk * mix(0.72, 0.3, uLampNight);
#ifdef Q_COATS
  qInk *= qCoatInk;
#endif
#ifdef Q_RESIDENT_NEAR
  // A face some steps off keeps its outline, without a line under every rise of it (facePaint.ts).
  qInk *= qFaceInk;
#endif
  ${pen}
  outgoingLight = mix(outgoingLight, outgoingLight * vec3(0.16, 0.12, 0.2), qInk);
}`;

/**
 * Gives a kit shader (patched with a lamp first: it needs `vQWNor`, `vQWPos` and `uLampNight`) the ink
 * edge of a moving figure, and `lift` more light by day. `pen` is a line of GLSL that may press `qInk` lighter.
 */
export function patchFigureEdge(shader: WebGLProgramParametersWithUniforms, lift = 1, pen = ''): void {
  shader.uniforms.uFigureInk = FIGURE_INK;
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform float uFigureInk;')
    .replace('#include <opaque_fragment>', `${figureEdge(lift, pen)}\n#include <opaque_fragment>`);
}

interface ResidentBinding {
  surface?: KitSurfaceUniforms;
  lamp?: KitLampOptions;
}

/**
 * With `surface`, residents draw the kit's surface ids through its surface table (wood grain,
 * cloth, ...); with `lamp` as well they take the light map's lamplight plus a warm rim at night.
 * `lamp` is ignored without `surface`. With neither, the material compiles as it always did.
 * Both can also arrive later through `bindResidentMaterial`.
 */
export function createResidentMaterial(
  surface?: KitSurfaceUniforms,
  lamp?: KitLampOptions,
  near = false,
): MeshLambertMaterial {
  // Lambert like the kit material; the old matte standard material had next to no specular.
  const m = new MeshLambertMaterial({ vertexColors: true });
  const time = { value: 0 };
  m.userData.time = time;
  // The near level's material reads the `grow` attribute: small details grow in between the
  // two distances of `userData.near` (all there at x, gone at y, in tiles from the camera), and
  // eyelids blink. A define, so the other levels' program is untouched.
  const nearRange = { value: new Vector2(RESIDENT_NEAR_FULL, RESIDENT_NEAR_GONE) };
  m.userData.near = nearRange;
  if (near) m.defines = { ...m.defines, Q_RESIDENT_NEAR: '' };
  m.userData.residentBinding = { surface, lamp } satisfies ResidentBinding;
  // Folk move, so their surfaces are laid from the figure's own position.
  if (surface) {
    usePatternLocal(m);
    m.defines = { ...m.defines, Q_RESIDENT_SNOW: '' };
  }
  m.onBeforeCompile = (shader) => {
    const { surface: sf, lamp: lp } = m.userData.residentBinding as ResidentBinding;
    shader.uniforms.uTime = time;
    shader.uniforms.uNear = nearRange;
    shader.uniforms.uWay = WAY_UNIFORM;
    if (m.userData.rigTest) shader.uniforms.uRigTest = m.userData.rigTest as { value: Vector4 };
    if (m.userData.rigHand) shader.uniforms.uRigHand = m.userData.rigHand as { value: Vector4 };
    if (sf) patchKitShader(shader, sf, lp);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${RESIDENT_VERTEX_HEAD}\n${TAILOR_VERTEX_HEAD}`)
      .replace(
        '#include <beginnormal_vertex>',
        '#include <beginnormal_vertex>\nqRigSetup();\nobjectNormal = qRigNormal(objectNormal);',
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\n${RESIDENT_GROW_VERTEX}\n${RESIDENT_SWITCH_VERTEX}\ntransformed = qRigPoint(transformed);`,
      )
      .replace('#include <color_vertex>', `${RESIDENT_COLOR_VERTEX}\n${TAILOR_VERTEX}`);
    // Folds, seams, combed hair and laces, on the near level's own pixels (tailor.ts), under the weave.
    if (near)
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${TAILOR_FRAGMENT}`)
        .replace(
          '#include <color_fragment>',
          '#include <color_fragment>\ndiffuseColor.rgb = qTailor(diffuseColor.rgb);',
        );
    if (sf && lp) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>\n${RESIDENT_RIM_FRAGMENT}`,
      );
      // (The near level's painter says where the pen is lifted; the others carry it in the color's fourth number.)
      patchFigureEdge(shader, FIGURE_LIFT, near ? '' : 'qInk *= vColor.a;');
    }
  };
  m.customProgramCacheKey = () => {
    const { surface: sf, lamp: lp } = m.userData.residentBinding as ResidentBinding;
    const test = m.userData.rigTest ? '-rigtest' : '';
    return `qoti-resident${sf ? '-surface' : ''}${sf && lp ? '-lamp' : ''}${near ? '-near' : ''}${test}`;
  };
  return m;
}

/**
 * For the gallery's joint sheets: makes a resident material add a pose of its own to whatever
 * the motion gives, and returns it to be set: x the elbows' flex, y the knees', z the spine's bow
 * forward, w its twist (radians). A define, so the game's programs are untouched.
 */
export function useRigTest(m: MeshLambertMaterial): Vector4 {
  const pose = new Vector4();
  m.userData.rigTest = { value: pose };
  // And the hands: x how far they close, y and z the wrists, w the forearms' turn (`qGrip`, `qWrist`, `qTurnIn`).
  m.userData.rigHand = { value: new Vector4() };
  m.defines = { ...m.defines, Q_RIG_TEST: '' };
  m.needsUpdate = true;
  return pose;
}

/** The define that lays a kit material's patterns from local position (`usePatternLocal`). */
export const KIT_PATTERN_LOCAL = 'Q_PATTERN_LOCAL';

/**
 * Lays a kit material's patterns from each vertex's position before the instance (or batch)
 * matrix instead of from world position, for moving pieces (carts, folk), so wood grain and cloth
 * travel with them instead of sliding across them. Lighting, snow and the light map read stay in
 * world space. Set it on a material of moving pieces only: static pieces keep world-laid patterns,
 * which line up across neighbors. A define, so it compiles its own program.
 */
export function usePatternLocal(m: Material): void {
  m.defines = { ...m.defines, [KIT_PATTERN_LOCAL]: '' };
  m.needsUpdate = true;
}

/**
 * Gives a resident material its surface table and lamp after creation (the env only exists
 * once the layer is initialised). Call before the first render.
 */
export function bindResidentMaterial(
  m: MeshLambertMaterial,
  surface: KitSurfaceUniforms,
  lamp?: KitLampOptions,
): void {
  m.userData.residentBinding = { surface, lamp } satisfies ResidentBinding;
  usePatternLocal(m);
  m.defines = { ...m.defines, Q_RESIDENT_SNOW: '' };
}

/**
 * How much of the kit's snow cover a figure's face takes by its paint channel: clothes (paint 1)
 * half of it, fur (2 and 3) and fixed color (faces, eyes, noses, ears, paws) none. The resident
 * vertex shader writes the same numbers.
 */
export const RESIDENT_SNOW_CLOTH = 0.5;
export function residentSnowFactor(paint: number): number {
  return paint > 0.5 && paint < 1.5 ? RESIDENT_SNOW_CLOTH : 0;
}

/** The near level's small details are all there inside this distance (tiles) and gone by the next. */
export const RESIDENT_NEAR_FULL = 6.5;
export const RESIDENT_NEAR_GONE = 10;

// A detail's vertices slide from where it grows (grow.xyz) to their place as the camera comes
// in; an eyelid (grow.w 2) lies folded on the lid line and shuts for a moment every few seconds. The dark
// of an eye (grow.w 3) looks: at whoever stands before it, the player on the evening walk included, for a few
// seconds at a time, and between times at the lane, a hand, the sky.
const RESIDENT_GROW_VERTEX = /* glsl */ `
#if defined(Q_RESIDENT_NEAR) && defined(USE_INSTANCING)
  if (grow.w > 2.5 && grow.w < 3.5) {
    vec3 qEye = (modelMatrix * instanceMatrix * vec4(0.0, ${FACE.eyeY.toFixed(4)}, 0.0, 1.0)).xyz;
    vec3 qTo = cameraPosition - qEye;
    float qFar = length(qTo);
    qTo = normalize(transpose(mat3(modelMatrix * instanceMatrix)) * qTo);
    float qTurned = iGait.w - 4.0 * floor((iGait.w + 2.0) * 0.25);
    float qC = cos(qTurned);
    float qS = sin(qTurned);
    qTo = vec3(qTo.x * qC - qTo.z * qS, qTo.y, qTo.x * qS + qTo.z * qC);
    float qSlot = floor(uTime * 0.31 + iMotion.z * 1.7);
    float qMood = fract(sin(qSlot * 12.9898 + iMotion.z * 78.233) * 43758.5453);
    vec2 qIdle = vec2(fract(qMood * 7.31) - 0.5, (fract(qMood * 13.7) - 0.62) * 0.6) * 1.5;
    float qAt = step(qMood, 0.68) * step(0.35, qTo.z) * step(qFar, 9.0);
    vec2 qGaze = mix(qIdle, clamp(qTo.xy / max(qTo.z, 0.35), vec2(-1.0), vec2(1.0)), qAt);
    // Along the eye's own round, which turns away from the nose on either side.
    qGaze *= vec2(0.0012, 0.0005);
    transformed += vec3(qGaze, -qGaze.x * sign(grow.x) * 0.34);
  } else if (grow.w > 0.5 && grow.w < 2.5) {
    vec3 qAt = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    float qNear = 1.0 - smoothstep(uNear.x, uNear.y, distance(cameraPosition, qAt));
    if (grow.w > 1.5) qNear *= 1.0 - smoothstep(0.0, 0.022, abs(fract(uTime * 0.19 + iMotion.z * 0.618) - 0.03));
    transformed = mix(grow.xyz, transformed, qNear);
  }
#endif
`;

// The two arm poses that hold something fixed in the figure's frame (walk.ts).
const UP = armGlsl(ARM_UP);
const FULL = armGlsl(ARM_FULL);
// The poses that put a hand on something (armPoses.ts).
const HAT = armGlsl(HELD.hat.pose);
const SHADE = armGlsl(HELD.shade.pose);
const CARRY = armGlsl(HELD.carry.pose);
const CLAP_IN = armGlsl(HELD.clapIn.pose);
const CLAP_OUT = armGlsl(HELD.clapOut.pose);
const CONCERTINA = armGlsl(HELD.concertina.pose);
const READ = armGlsl(HELD.read.pose);
const FIDDLE = armGlsl(HELD.fiddle.pose);
const BOW = armGlsl(HELD.bow.pose);
const RING = armGlsl(HELD.ring.pose);
const RING_UP = armGlsl(HELD.ringUp.pose);
const RIBBON = armGlsl(HELD.ribbon.pose);

/** A held pose as the left arm has it, for `side` to turn: vec4(ax, ay, az, elbow). */
const arm4 = (h: HeldPose): string => {
  const p = h.pose;
  return `vec4(${gl(p.ax)}, ${gl(p.ay * h.side)}, ${gl(p.az * h.side)}, ${gl(p.elbow)})`;
};

// The rig's places as GLSL, written from rig.ts so the shader holds no copy of its own.
const gl = (n: number): string => (Number.isInteger(n) ? n.toFixed(1) : String(Number(n.toFixed(5))));
const glv = (v: readonly number[]): string => `vec3(${v.map(gl).join(', ')})`;
/** A pivot that is mirrored for the right side: its x times `side`. */
const glSide = (v: readonly number[]): string => `vec3(${gl(v[0]!)} * side, ${gl(v[1]!)}, ${gl(v[2]!)})`;
const P_SHOULDER = RIG_PIVOTS[RIG.armL];
const P_HIP = RIG_PIVOTS[RIG.legL];
const P_NECK = glv(RIG_PIVOTS[RIG.head]);
const P_SPINE = glv(SPINE_PIVOT);
const P_SEAT = glv(HAT_SEAT_AT);

const RESIDENT_VERTEX_HEAD = /* glsl */ `
#ifdef Q_RESIDENT_NEAR
attribute vec4 grow;
uniform vec2 uNear;
#endif
attribute float paint;
attribute float rig;
// P9E0: the two fur tints, each its sRGB hex as one exact float (0xrrggbb, see packFur), so the near
// material's attributes stay within the 16 a GPU must offer once iGait is in.
// A vec4 with no more attribute slots than the vec2 it was: z and w are the scale the instance
// matrix gives a head about the neck and a hat about its seat (packScale; 0, or a buffer of two
// numbers, is none), which the spine needs to carry a head with the neck it sits on.
attribute vec4 iFur;
#ifdef Q_RIG_TEST
uniform vec4 uRigTest;
uniform vec4 uRigHand;
#endif
attribute vec4 iMotion;
// P9E0: the gait (x walk damp, y stride offset, z posture, w reserved); all zeros is the plain walk.
attribute vec4 iGait;
uniform float uTime;
// The ways of walking (ways.ts), ${WAY_STRIDE} rows a way.
uniform vec4 uWay[${WAY_ROWS.length}];
vec3 qLinear(vec3 c) {
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
}
vec3 qFur(float h) {
  return qLinear(vec3(floor(h / 65536.0), mod(floor(h / 256.0), 256.0), mod(h, 256.0)) / 255.0);
}
// One of the two twelve-bit colors of a far figure's second tint (0xrgb, see packFurPair).
vec3 qFurHalf(float h) {
  return qLinear(vec3(floor(h / 256.0), mod(floor(h / 16.0), 16.0), mod(h, 16.0)) / 15.0);
}
// A shoe's leather is its wearer's own, by the seed: a brown, a darker one, black, a chestnut, a tan, an oxblood, over the
// brown it is modeled in (kits/figureBody.ts). Its sole stays dark, and so does whatever else is painted as it is.
vec3 qLeather() {
  float q = floor(rig + 0.5);
  if (color.r < 0.038 || position.y > 0.024 || !((q > 2.5 && q < 4.5) || (q > 10.5 && q < 12.5) || q > 16.5)) return vec3(1.0);
  float k = fract(iMotion.z * 0.377 + 0.13) * 6.0;
  return k < 1.4 ? vec3(1.0) : k < 2.4 ? vec3(0.62, 0.64, 0.7) : k < 3.4 ? vec3(0.3, 0.44, 0.7) : k < 4.4 ? vec3(2.1, 1.5, 1.0) : k < 5.2 ? vec3(3.5, 2.9, 2.0) : vec3(1.55, 0.52, 0.72);
}
vec3 qPivot;
vec3 qShift;
// A shift of the whole figure (the bow at the hips of a figure at work, see qRigSetup).
vec3 qBody;
float qAx;
float qAy;
float qAz;
float qHx;
float qHy;
float qHb;
// The head's tilt to one side (positive to the figure's left), before it nods and turns.
float qHz;
// P9E0: the joints' flex in radians, 0 straight: the elbows bend the forearm forward, the knees the
// shin backward. qRigSetup sets the one on this vertex's side; qJoint, qJw and qBend are the vertex's
// own joint: its pivot, how much of the flex it takes (0 above it, 0.5 on its ring, 1 below) and the
// signed angle about x it turns by.
float qElbowL;
float qElbowR;
float qKneeL;
float qKneeR;
vec3 qJoint;
float qJw;
float qBend;
// The ankles' flex in radians (0 the foot square to the shin, positive the toe down); qRigSetup
// sets the one on this vertex's side. qFoot is 1 on a vertex of a foot, qFootBend its turn about its
// ankle (qAnkleP), which it takes before the knee's and the hip's; qFootShare how much of the foot's own turn it takes
// (a shoe's collar half, and so the stocking in it, for the shin goes one way out of it and the foot the other).
float qAnkleL;
float qAnkleR;
float qFoot;
float qFootShare;
float qFootBend;
// The toes' turn out about the ankle's upright, before the foot rolls (positive to the figure's left).
float qFootTurn;
vec3 qAnkleP;
// The spine: a bow forward (x), a lean to the figure's left (y) and a twist to its left (z),
// radians, about the small of the back; every vertex above the waist takes it last, by its share qSw
// (arms, the head and what rides it all of it, legs none, the trunk and what is worn on it by rest
// height through the waist). qBreath is the breath in the chest (0 out to 1 in).
vec3 qSpine;
float qSw;
float qTrunk;
float qBreath;
float qPlait;
vec3 qSpineTurn(vec3 p, float w) {
  float c = cos(qSpine.x * w), s = sin(qSpine.x * w);
  p = vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c);
  c = cos(qSpine.y * w); s = sin(qSpine.y * w);
  p = vec3(p.x * c + p.y * s, -p.x * s + p.y * c, p.z);
  c = cos(qSpine.z * w); s = sin(qSpine.z * w);
  return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
}
// A scale packed by packScale (eight bits an axis, 0.5 to 2.49); below 1.5 is none.
vec3 qUnpackScale(float v) {
  if (v < 1.5) return vec3(1.0);
  float z = floor(v / 65536.0);
  float y = floor((v - z * 65536.0) / 256.0);
  return vec3(v - z * 65536.0 - y * 256.0, y, z) / 128.0 + 0.5;
}
vec3 qRot(vec3 p) {
  float c = cos(qAx), s = sin(qAx);
  p = vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c);
  c = cos(qAz); s = sin(qAz);
  p = vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z);
  c = cos(qAy); s = sin(qAy);
  return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
}
// The head nods (about x) and turns (about y) at the neck; ears and hats ride it.
vec3 qHead(vec3 p) {
  float c = cos(qHz), s = sin(qHz);
  p = vec3(p.x * c + p.y * s, -p.x * s + p.y * c, p.z);
  c = cos(qHx); s = sin(qHx);
  p = vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c);
  c = cos(qHy); s = sin(qHy);
  return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
}
// P9E0: a turn about x by a (a joint's bend, before its limb's swing).
vec3 qBendX(vec3 p, float a) {
  float c = cos(a), s = sin(a);
  return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c);
}
vec3 qToes(vec3 p) {
  float c = cos(qFootTurn), s = sin(qFootTurn);
  return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
}
// A person's own build, laid on the figure at rest before anything turns (figureShape.ts); qLs is how much of its
// limb's turn a vertex takes where an arm or a thigh grows out of the trunk (limbShare in rig.ts), and qArmy, qLeggy
// whether it is of an arm or a leg at all.
float qLs;
float qArmy;
float qLeggy;
${shapeGlsl()}// A hand: how far it closes past the easy curl it is built with (1 a fist, below 0 opened flat), its wrist (x the palm
// tipping in, y the hand tipping up toward the thumb) and the forearm's turn (positive the back of the hand forward).
// Set by the arm's motion in qRigSetup for the side the vertex is on, and laid on the hand at rest (kits/figureBody.ts).
float qGrip;
vec2 qWrist;
float qTurnIn;
${handGlsl()}
// The walk's numbers and a leg's path through its cycle (walk.ts, where the client reads them too).
${walkGlslConsts()}${walkGlsl()}${walkFootGlsl()}${walkHipsGlsl()}${taskBeatGlsl()}
// Where a head at ease looks, -1 to 1: a new place every few seconds, gone to in half a second and stayed on.
float qLookTo(float t, float seed, float salt) {
  float s = t * 0.21 + seed * 1.37 + salt;
  float i = floor(s);
  float a = fract(sin(i * 12.9898 + seed + salt) * 43758.5453) * 2.0 - 1.0;
  float b = fract(sin((i - 1.0) * 12.9898 + seed + salt) * 43758.5453) * 2.0 - 1.0;
  return mix(b * abs(b), a * abs(a), smoothstep(0.0, 0.11, s - i));
}
// An arm in one of the ways of carrying them (MANNER), as the left arm has it: vec4(ax, ay, az, elbow), the right taking
// ay and az turned round; w below 0 where this arm is its owner's own. qMannerHand is what the hand does there: x the
// grip, y and z the wrist, w the forearm's turn.
vec4 qMannerHand;
vec4 qMannerArm(float m, float side) {
  qMannerHand = vec4(0.45, 0.0, 0.0, 0.0);
  if (m < 1.5) {
    qMannerHand = side > 0.0 ? vec4(0.75, 0.15, 0.0, 0.2) : vec4(0.4, 0.1, 0.0, 0.3);
    return side > 0.0 ? ${arm4(HELD.behindL)} : ${arm4(HELD.behindR)};
  }
  if (m < 4.5) {
    qMannerHand = vec4(0.3, ${gl(IN_POCKET.wrist[0])}, ${gl(IN_POCKET.wrist[1])}, 0.0);
    return (m < 2.5 && side < 0.0) || (m > 2.5 && m < 3.5 && side > 0.0) ? vec4(0.0, 0.0, 0.0, -1.0) : ${arm4(IN_POCKET)};
  }
  if (m < 5.5) {
    qMannerHand = side > 0.0 ? vec4(0.5, 0.25, 0.0, 0.3) : vec4(0.3, 0.1, 0.0, 0.4);
    return side > 0.0 ? ${arm4(HELD.foldedL)} : ${arm4(HELD.foldedR)};
  }
  if (m < 6.5) {
    qMannerHand = side > 0.0 ? vec4(0.7, 0.2, 0.1, 0.5) : vec4(0.55, 0.1, 0.1, 0.4);
    return side > 0.0 ? ${arm4(HELD.claspedL)} : ${arm4(HELD.claspedR)};
  }
  qMannerHand = vec4(0.35, 0.3, 0.0, 0.5);
  return m < 7.5 == side > 0.0 ? ${arm4(HELD.onHip)} : vec4(0.0, 0.0, 0.0, -1.0);
}
// The beat of what is being done, for the face (expressions.ts): a stroke of work, a task's, the draw at a pipe.
float qBeat;
// Cloth that hangs from the waist: whether this vertex is of it, and where it has been laid (hem.ts).
float qHemOn;
${hemGlsl()}
#ifndef Q_RESIDENT_NEAR
${FOLD_GLSL}
#endif// What a figure's motion does to a vertex of a rig group. (A vertex of a hem asks for both legs first, so it is told the
// group instead of reading its own: \`qRigSetup\`, below.)
void qRigSetAs(float rig) {
  qPivot = vec3(0.0); qShift = vec3(0.0); qBody = vec3(0.0); qAx = 0.0; qAy = 0.0; qAz = 0.0; qHx = 0.0; qHy = 0.0; qHz = 0.0; qHb = 0.0;
  qElbowL = 0.0; qElbowR = 0.0; qKneeL = 0.0; qKneeR = 0.0; qJoint = vec3(0.0); qJw = 0.0; qBend = 0.0;
  qAnkleL = 0.0; qAnkleR = 0.0; qFoot = 0.0; qFootBend = 0.0; qFootTurn = 0.0; qAnkleP = vec3(0.0);
  qSpine = vec3(0.0); qSw = 0.0; qTrunk = 0.0; qBreath = 0.0; qPlait = 0.0;
  qLs = 1.0; qArmy = 0.0; qLeggy = 0.0; qGrip = 0.0; qWrist = vec2(0.0); qTurnIn = 0.0;
  qShapeSet();
  // P9E0: below a joint (9 to 12) or on its rings (13 to 16), a vertex swings with its limb (qg, 1 to 4).
  // A ring vertex's value is its ring's id plus its share of the bend less a half (ringValue in
  // rig.ts), so a joint is a run of rings from none of the bend to all of it; a foot (17, 18) is below
  // its knee and bends at its ankle too.
  float qr = floor(rig + 0.5);
  float qg = qr;
  if (qr > 8.5 && qr < 16.5) {
    qJw = qr > 12.5 ? 0.5 + (rig - qr) : 1.0;
    qg = qr - (qr > 12.5 ? 12.0 : 8.0);
  } else if (qr > 16.5) {
    qJw = 1.0;
    qFoot = 1.0;
    qg = qr - 14.0;
  } else if (qr > 0.5 && qr < 4.5) qLs = 1.0 - (qr - rig) / ${gl(LIMB_SPAN)};
  if (qg > 0.5 && qg < 2.5) qArmy = 1.0;
  else if (qg > 2.5 && qg < 4.5) qLeggy = 1.0;
  qFootShare = qFoot > 0.5 ? 1.0 - 2.0 * (qr - rig) : 0.0;
  if (qStockinged(qLeggy)) {
    qFootShare = 0.5 - 0.5 * smoothstep(0.0195, 0.0275, position.y);
    qFoot = qFootShare > 0.0 ? 1.0 : 0.0;
  }
  // The vertex's share of the spine (spineShare in rig.ts).
  if (qr < 0.5 || (qr > 5.5 && qr < 6.5)) {
    qTrunk = 1.0;
    qSw = smoothstep(${gl(SPINE_BAND[0])}, ${gl(SPINE_BAND[1])}, position.y);
  } else if (qg < 2.5 || qg > 4.5) qSw = 1.0;
  if (qg > 4.5 && qg < 5.5) qPlait = 1.0;
  // P9E0: the gait: gAmp scales the walk's swings (damped to none, a longer or shorter stride), gPost
  // stoops (below 0) or straightens (above 0) the head and the free arms.
  // gLive is the walk's share (1 less the damp), gSwing the legs' reach either way for the stride
  // (the client turns distance into phase by the same sum, so a planted foot stays put), gRun how far
  // the stride has gone from a walk to a run. iGait.w is the head's turn plus four times the arm
  // swing's offset in eighths (packGaitAux).
  // (Two more than the damp, or four: into a motion or out of it from a stand on the left leg, or on the right.)
  float gFrom = floor(iGait.x * 0.5 + 0.001);
  float gDamp = clamp(iGait.x - gFrom * 2.0, 0.0, 1.0);
  float gLive = 1.0 - gDamp;
  float gAmp = gLive * (1.0 + iGait.y);
  // (iGait.z is the posture plus four times how far into its manner the figure is, in 63rds: packPosture.)
  float gSettled = floor((iGait.z + 2.0) * 0.25);
  float gPost = clamp(iGait.z - gSettled * 4.0, -1.0, 1.0);
  // (And 64 of those for each way of walking: ways.ts, whose rows are in uWay.)
  float gWay = floor(gSettled / 64.0);
  gSettled = (gSettled - gWay * 64.0) / 63.0;
  float gSwing = min(Q_SWING_MAX, max(0.0, Q_SWING * (1.0 + iGait.y))) * gLive;
  float gRun = smoothstep(Q_RUN_FROM, Q_RUN_FULL, iGait.y);
  float gArm = floor((iGait.w + 2.0) * 0.25);
  float gHead = iGait.w - gArm * 4.0;
  float gManner = floor((gArm + 16.0) / 32.0);
  gArm = 1.0 + (gArm - gManner * 32.0) * 0.125;
  // (And how far a hand is up to a wave on the walk, or both round a load, in fifteenths; nobody having said, all the way.)
  float gRaised = floor(gManner / 16.0);
  gManner -= gRaised * 16.0;
  gRaised = gRaised < 0.5 ? 1.0 : smoothstep(0.0, 1.0, gRaised / 15.0);
  float anim = iMotion.x;
  float ph = iMotion.y;
  float seed = iMotion.z;
  // iMotion.w: the arm held out to a partner (hold, 0 to 2) plus four times a work motion or an
  // instrument (kind: 0 hammer, 1 dig, 2 stir, 3 sweep; for play 0 fiddle, 1 accordion, 2 drum, and P7C's
  // 3 lute, 4 pipe, 5 whistling).
  float hold = mod(iMotion.w, 4.0);
  float kind = floor(iMotion.w * 0.25 + 0.01);
  float t = uTime;
  // AgentAnim from the sim below 16 (C5E draws run and dance); the client's own motions from 16
  // (MOTION): 16 talk, 17 wave while walking, 18 wave standing, 19 sit, 20 dance, 21 clap, 22 play.
  bool wave = anim > 16.5 && anim < 18.5;
  bool walk = (anim > 0.5 && anim < 2.5) || (anim > 16.5 && anim < 17.5);
  bool carry = anim > 1.5 && anim < 2.5;
  bool hop = anim > 2.5 && anim < 3.5;
  bool work = anim > 3.5 && anim < 4.5;
  bool talk = anim > 15.5 && anim < 16.5;
  bool sit = anim > 18.5 && anim < 19.5;
  bool dance = anim > 19.5 && anim < 20.5;
  bool clap = anim > 20.5 && anim < 21.5;
  bool play = anim > 21.5 && anim < 22.5;
  // The doings' motions (MOTION.reach to MOTION.hold).
  bool reach = anim > 22.5 && anim < 23.5;
  bool throwing = anim > 23.5 && anim < 24.5;
  bool skip = anim > 24.5 && anim < 25.5;
  bool puff = anim > 25.5 && anim < 26.5;
  bool turnRope = anim > 26.5 && anim < 27.5;
  bool holding = anim > 27.5 && anim < 28.5;
  // Standing at ease (MOTION.stand), and with it the two other motions a free figure stands in
  // (talking, the standing wave): the phase is the weight (-1 on the right leg to 1 on the left).
  // For stand the kind is a small act (STAND) and the gait's damp how far through it (0 to 1): its
  // envelope ae rises over the first fifth and falls over the last.
  bool stand = anim > 28.5 && anim < 29.5;
  // A thing done with the hands (MOTION.task, the kind a TASK) and asleep out of doors
  // (MOTION.sleep, the kind a SLEEP).
  bool task = anim > 29.5 && anim < 30.5;
  bool sleep = anim > 30.5 && anim < 31.5;
  bool atEase = stand || talk || (wave && !walk);
  // As a walk damps away the weight comes to rest on the foot that stands (at the phase a walk ends on and begins from,
  // the left's at an even half turn, the right's at an odd), so stopping and setting off are one movement.
  float weight = atEase ? clamp(ph, -1.0, 1.0) : walk ? cos(ph) * gDamp * gDamp : gFrom > 1.5 ? -1.0 : gFrom;
  float act = stand ? kind : 0.0;
  float ae = act > 0.5 ? smoothstep(0.0, 0.2, gDamp) * (1.0 - smoothstep(0.8, 1.0, gDamp)) : 0.0;
  // A greeting on a walk rides the wave's kind above its held hands (GREET): 1 a hand to the hat,
  // 2 a nod. gNod is the nod, twice in the greeting's few seconds.
  float greet = walk && wave ? floor(kind * 0.25 + 0.01) : 0.0;
  float gNod = greet > 0.5 ? max(0.0, sin(t * 2.4 + seed)) * gRaised : 0.0;
  // A wave is from the elbow: walking or standing by its own motion, or as an act of standing at ease; wv is how far up
  // the hand is.
  bool waving = (wave && greet < 1.5) || (act > 5.5 && act < 6.5);
  float wv = !wave ? ae : walk ? gRaised : 1.0 - gDamp;
  // Walking, the kind says which hands are full (WALK_HELD): that arm keeps still.
  float heldArm = walk ? mod(kind, 4.0) : 0.0;
  // The pipe's draw: up to the mouth for a few seconds in every ten or so.
  // Seated (MOTION.sit), kind 1 reads a newspaper held up in both hands and kind 2 smokes a pipe.
  // Four more (SIT_GROUND) sits on the ground with the knees up, for a seat too low to hang the
  // shins from (a blanket on the grass).
  bool sitLow = sit && kind > 3.5;
  float sitKind = sit ? mod(kind, 4.0) : 0.0;
  // (Folded to one side, 1 with the legs to the right; whoever eats has the right hand for it and leans on the left.)
  float over = sitLow && ph > 3.5 && sitKind < 0.5 ? -1.0 : 1.0;
  bool reading = sit && sitKind > 0.5 && sitKind < 1.5;
  bool sitPipe = sit && sitKind > 1.5 && sitKind < 2.5;
  // Kind 3 (SIT_MOUTH) a crust or a cup to the mouth, slower than the pipe and with a pause.
  bool sitMouth = sit && sitKind > 2.5;
  float draw = (puff || sitPipe) ? smoothstep(0.35, 0.7, sin(t * 0.55 + seed)) : 0.0;
  if (sitMouth) draw = smoothstep(0.55, 0.85, sin(t * 0.42 + seed));
  // A motion that is not the gait's own says by its damp how far there is still to go into it (or out of it again): the
  // whole pose is eased from an ordinary stand (gIn), so nobody is one thing in one picture and another in the next.
  bool ring = dance && kind > 0.5 && kind < 1.5;
  float gIn = walk || atEase || ring ? 1.0 : gLive;
  if (sit) qShSeat = gIn;
  // At work a figure bends at the hips, not at the ankles. wLean is the lean the client gives
  // the whole body for this kind of work (WORK_LEAN in walk.ts: one table writes these lines and
  // the client's poseBody reads it, by the same clock and seed); qBody carries the whole figure
  // back and down by it and the legs turn upright again about the hips, so the feet stay where they
  // stand while the back bows over the work. wBeat is the work's stroke (1 at the blow, the thrust,
  // the push).
  // The bow is shared (BOW_HIPS in walk.ts): wHip of it at the hips (the client tips the figure
  // by it and qBody stands the legs back up under it), the rest through the spine (qSpine.x, below).
  float wLean = 0.0;
  float wHip = 0.0;
  float wBeat = 0.0;
  if (work) {
    ${workGlsl()}
    wHip = wLean * ${gl(BOW_HIPS)};
    qBody = vec3(0.0, (cos(wHip) - 1.0) * Q_HIP, -sin(wHip) * Q_HIP);
  }
  // A task (TASKS in tasks.ts, the client's taskBody reads the same table): each hand between
  // its two poses on its own beat (tBeat the right and the body, tBeatL the left, a share of a cycle
  // behind for hand over hand), and the bow at the hips as at work.
  float tRate = 0.0; float tDuty = 1.0; float tRise = 0.5; float tLag = 0.0;
  float tBeat = 0.0; float tBeatL = 0.0;
  vec4 tRa = vec4(0.0); vec4 tRb = vec4(0.0); vec4 tLa = vec4(0.0); vec4 tLb = vec4(0.0);
  vec2 tLeanAB = vec2(0.0); vec2 tKneeAB = vec2(0.0); vec2 tHeadAB = vec2(0.0); vec2 tTurnAB = vec2(0.0);
  // The hands on a task: the right's grip at rest and at the stroke's peak, and the left's.
  vec3 tGrip = vec3(0.9);
  if (task) {
    ${taskGlsl()}
    wHip = wLean * ${gl(BOW_HIPS)};
    qBody = vec3(0.0, (cos(wHip) - 1.0) * Q_HIP, -sin(wHip) * Q_HIP);
  }
  // Whoever is still coming to it, or leaving off, bows by so much less (and the client leans them by the same share).
  if (gIn < 1.0 && (work || task)) {
    wHip *= gIn;
    qBody = vec3(0.0, (cos(wHip) - 1.0) * Q_HIP, -sin(wHip) * Q_HIP);
  }
  qBeat = work ? 0.5 + 0.5 * wBeat : task ? tBeat : draw;
  // The way somebody walks (ways.ts): the hips' turn and drop, the chest, how far it goes over the standing foot; the
  // elbow's two, the arms off the sides, the hand; the feet, the knee, the toes, the legs' width.
  int wi = int(gWay + 0.5) * ${WAY_STRIDE};
  vec4 way0 = uWay[wi];
  vec4 way1 = uWay[wi + 1];
  vec4 way2 = uWay[wi + 2];
  // (How much they look about, the knees' bend, the back's bow, how the head is carried on it.)
  vec4 way3 = uWay[wi + 3];
  float wayLook = way3.x;
  // What is said with the hands (GESTURE, the client's choice for this phrase, and which hand leads): how high the
  // gesture is, up quickly and down slowly as its phrase goes by (the damp), and the beats in it.
  float say = talk ? mod(kind, ${gl(GESTURE_LEFT)}) : 0.0;
  float lead = talk && kind > ${gl(GESTURE_LEFT - 0.5)} ? 1.0 : -1.0;
  float ge = say > 0.5 ? smoothstep(0.0, 0.2, gDamp) * (1.0 - smoothstep(0.74, 1.0, gDamp)) : 0.0;
  // (All of a talker's own sway comes in and goes with the phrase, so the word can pass between two without a jump.)
  float te = talk ? smoothstep(0.0, 0.2, gDamp) * (1.0 - smoothstep(0.8, 1.0, gDamp)) : 0.0;
  float gb = 0.5 - 0.5 * cos(clamp((gDamp - 0.15) / 0.57, 0.0, 1.0) * 6.28318 * (say > 2.5 && say < 3.5 ? 3.0 : 2.0));
  // Somebody listening stands with no act and says so by the damp: above nothing the head keeps to who is talking, up to
  // 0.3 it comes over to one side, and what is above that is a nod.
  float heed = stand && act < 0.5 ? gDamp : 0.0;
  // The spine. Every motion bends it where a person would, so nothing tips as a plank.
  // A stoop (gPost below 0: an elder, the weary, a load) bows it, a tall carriage lifts the chest.
  float stoop = max(0.0, -gPost) * ${gl(WALK.stoop)} - max(0.0, gPost) * 0.03;
  // The pelvis as the client has turned and dropped the whole figure on a walk (walkHips), taken back out of what hangs from
  // it; and how far the chest leans to its left when all is said, for the arms hang plumb and the head comes back level.
  vec2 hips = walk ? qHips(ph, way0.xy, gLive) : vec2(0.0);
  float chestLean = 0.0;
  // A task's own turn, by the client for the whole figure (TURN_HIPS), which the feet do not take.
  float feetBack = 0.0;
  // Lying down or getting up again, how far the thighs are bent (radians).
  float fold = 0.0;
  if (walk) {
    // The pelvis goes round with the leg and drops to the swinging side; the chest goes the other way a beat later, over
    // the foot that stands, and nods as each foot takes the weight. The hips go over the standing foot too (qBody, and
    // the legs slant back under them). A run bows forward, a load leans the back against it, and full arms keep the
    // trunk quiet; all of it fades with the walk's damp.
    float wa = min(gAmp, 1.3);
    float calm = carry ? mix(1.0, 0.3, gRaised) : heldArm > 0.5 ? 0.6 : 1.0;
    chestLean = way0.w * cos(ph - ${gl(WALK.overLag)}) * wa + weight * ${gl(STAND_HIP.shoulders)};
    qSpine = vec3(
      stoop + way3.z * (0.45 + 0.55 * gLive) + ${gl(WALK.bowRun)} * gRun * gLive - (carry ? ${gl(WALK.carry)} * gRaised : 0.0) + ${gl(WALK.chestNod)} * cos(ph * 2.0 - 4.64) * wa,
      hips.y + weight * ${gl(STAND_HIP.tilt)} + chestLean,
      weight * -0.05 - hips.x - (way0.z * sin(ph - ${gl(WALK.chestLag)}) + ${gl(WALK.twistRun)} * gRun * sin(ph)) * wa * calm);
    qBody.x = ${gl(WALK.hipsOver)} * cos(ph - ${gl(WALK.overLag)}) * wa + hips.y * Q_HIP + weight * ${gl(STAND_HIP.shift)};
  }
  else if (atEase) {
    // The weight on one leg: the client tips the hips up over it (STAND_HIP), the spine brings the
    // shoulders back above it and a little past level, so they slope the other way, and turns them a little from the
    // free leg. The acts move the chest: it follows the head round a little
    // after it, arches for a stretch and a look at the sky, and the hands on the hips push it out.
    float turned = fract(seed * 0.618) < 0.5 ? 1.0 : -1.0;
    chestLean = weight * ${gl(STAND_HIP.shoulders)};
    qSpine = vec3(stoop + way3.z * 0.45, weight * ${gl(STAND_HIP.tilt)} + chestLean, weight * -0.05);
    qBody.x = weight * ${gl(STAND_HIP.shift)};
    if (act > 0.5 && act < 1.5) qSpine.z += ae * sin(gDamp * 6.28318 - 0.5) * 0.22 * turned;
    else if (act > 1.5 && act < 2.5) qSpine.x -= ae * 0.05;
    else if (act > 2.5 && act < 3.5) qSpine.x -= ae * (0.1 + 0.08 * sin(gDamp * 3.14159));
    else if (act > 3.5 && act < 4.5) qSpine.x -= ae * 0.1;
    // Talking, the chest goes with the hand that leads, and leans in to say it.
    if (talk) qSpine += vec3(ge * (0.03 + gb * 0.03) + sin(t * 0.8 + seed) * 0.012 * te, 0.0, sin(t * 0.5 + seed) * 0.03 * te - ge * lead * (say > 1.5 && say < 2.5 || say > 4.5 ? 0.0 : 0.07));
  }
  else if (work) {
    // The hammer goes up behind the right shoulder and comes down across; a rake is pulled with the back and pushed with
    // it; a spoon goes round and the trunk with it; a broom sweeps from the hips, the weight going over with it.
    float c = cos(t * 6.0 + seed);
    qSpine = vec3(wLean - wHip, kind > 1.5 && kind < 2.5 ? c * 0.035 : 0.0, kind < 0.5 ? wBeat * 0.13 - 0.05 : kind < 1.5 ? wBeat * 0.09 : kind < 2.5 ? wBeat * 0.07 : wBeat * -0.2);
    qBody.x = (kind < 0.5 ? 0.0 : kind < 1.5 ? wBeat * 0.003 : kind < 2.5 ? c * -0.003 : wBeat * -0.009) * gIn;
  }
  else if (task) {
    float turned = mix(tTurnAB.x, tTurnAB.y, tBeat);
    qSpine = vec3(wLean - wHip, 0.0, turned * ${gl(1 - TURN_HIPS)});
    feetBack = turned * ${gl(TURN_HIPS)} * gIn;
    qBody.x = turned * 0.018 * gIn;
  }
  else if (sit) {
    // Leaning back, the elbows on the knees, the hands in the lap; on the ground round the knees, back on the hands,
    // upright over crossed legs, over to one side. Whoever reads or eats sits up to it.
    float up = sitKind > 0.5 ? 0.35 : 1.0;
    if (sitLow) qSpine = ph < 0.5 ? vec3(${gl(SEATS.hugL.spine[0])}, 0.0, 0.0) : ph < 1.5 ? vec3(${gl(PROPPED.behind.spine[0])} * up, 0.0, 0.0) : ph < 2.5 ? vec3(${gl(SEATS.crossed.spine[0])}, sin(t * 0.4 + seed) * 0.02, 0.0) : vec3(0.05, ${gl(PROPPED.side.spine[1])} * up * over, 0.0);
    else qSpine = ph < 0.5 ? vec3(0.1, sin(seed * 3.0) * 0.03, 0.0) : ph < 1.5 ? vec3(${gl(SEATS.back.spine[0])}, sin(seed * 3.0) * 0.05, 0.0) : ph < 2.5 ? vec3(${gl(SEATS.elbows.spine[0])}, 0.0, 0.0) : ph < 3.5 ? vec3(${gl(SEATS.lapL.spine[0])}, 0.0, 0.0) : vec3(${gl(SEATS.edge.spine[0])}, sin(t * 1.6 + seed) * 0.03, sin(t * 0.7 + seed) * 0.08);
    if (reading) qSpine = vec3(0.05, 0.0, 0.0);
    else if (sitKind > 0.5) qSpine.x = clamp(qSpine.x, -0.2, 0.12);
    qSpine.x += stoop * 0.5;
    // On the ground the seat comes down onto it (the hips a thigh's half over the grass).
    if (sitLow) {
      qBody.y = ${gl(-SEAT_SINK)} * gIn;
    }
  }
  else if (sleep) {
    qSpine.x = kind < 0.5 ? 0.16 : 0.0;
    // Nobody lies down like a plank: half way there the knees are bent and the back is round.
    fold = sin(gIn * 3.14159);
    qSpine.x += fold * 0.5;
    qBody.y = (cos(fold) - 1.0) * Q_HIP;
  }
  else if (ring) qSpine.x = mix(0.03, -0.04, clamp(iGait.x, 0.0, 1.0));
  else if (dance) qSpine = vec3(kind > 1.5 ? -0.03 : 0.03, sin(ph * 2.0) * 0.05 * (kind > 1.5 ? 0.0 : 1.0), sin(ph) * (kind > 1.5 ? 0.0 : 0.14));
  else if (clap) qSpine = vec3(0.03 + 0.06 * (0.5 + 0.5 * cos(ph * 2.0)), sin(ph * 0.5 + seed) * 0.03, sin(ph * 0.5 + seed) * 0.06);
  else if (play) qSpine = vec3(0.07 + 0.06 * sin(ph * 2.0), 0.0, kind < 0.5 ? sin(ph) * 0.05 : 0.0);
  else if (reach) qSpine = vec3(-0.12, sin(t * 0.8 + seed) * 0.04, sin(t * 1.6 + seed) * 0.06);
  else if (throwing) {
    float u = fract(ph / 6.28318);
    float wind = smoothstep(0.0, 0.45, u) * (1.0 - smoothstep(0.55, 0.68, u));
    float after = smoothstep(0.55, 0.7, u) * (1.0 - smoothstep(0.8, 1.0, u));
    qSpine = vec3(0.1 - 0.22 * wind + 0.16 * after, 0.0, -0.36 * wind + 0.22 * after);
  }
  else if (skip) qSpine.x = 0.06;
  else if (turnRope) qSpine = vec3(0.04, 0.0, sin(ph) * 0.1);
  else if (holding) qSpine.x = 0.05;
  else if (hop) qSpine.x = 0.05 + 0.08 * abs(sin(t * 5.5 + seed));
  if (gIn < 1.0) {
    chestLean = weight * ${gl(STAND_HIP.shoulders)} * gDamp;
    qSpine = mix(vec3(stoop + way3.z * 0.45, weight * ${gl(STAND_HIP.tilt + STAND_HIP.shoulders)}, weight * -0.05), qSpine, gIn);
    qBody.x += weight * ${gl(STAND_HIP.shift)} * gDamp;
  }
  // The breath: the chest rises and falls where a figure is still enough to show it (standing,
  // talking, seated, holding), and comes in as a walk damps away.
  // And asleep, slow and deep (the client no longer breathes the whole figure).
  float quiet = walk ? gDamp : hop || work || task || dance || clap || skip || throwing || turnRope ? 1.0 - gIn : 1.0;
  if (quiet > 0.0) qBreath = quiet * (0.5 + 0.5 * sin(t * (gIn > 0.5 && sleep ? 1.1 : gIn > 0.5 && sit ? 1.5 : 1.8) + seed * 1.3));
#ifdef Q_RIG_TEST
  qSpine.x += uRigTest.z;
  qSpine.z += uRigTest.w;
#endif
  // The head, for the head itself and what rides it: it turns before the body does.
  if (qg > 4.5 && qg < 5.5 || qg > 6.5) {
    qHb = 1.0;
    // Walking, the head rides level over all that goes on under it: the chest's turn, its nod and its lean are taken
    // back out at the neck, a stoop only partly (one looks ahead out of it), and it looks about as much as its owner's
    // way of walking does. As the walk damps away the quiet of standing comes in, so stopping has no jump.
    // A greeting nods (more for a bare head, a little under the hand at the hat).
    if (walk) {
      float up = qLookTo(t, seed, 5.0);
      float aside = qLookTo(t, seed, 0.0);
      qHx = mix(sin(t * 0.8 + seed) * 0.015 + up * 0.16 + way3.w * 0.6 - way3.z * 0.35 - stoop * 0.5, -qSpine.x - 0.1 * gRun + stoop * 0.3 + way3.w + up * 0.1 * wayLook, gLive);
      qHx += sin(ph * 2.0) * 0.012 * gAmp + gNod * (greet > 1.5 ? 0.24 : 0.1);
      qHy = mix(aside * 0.55 - qSpine.z * 0.7, -hips.x - qSpine.z + aside * (0.08 + 0.5 * wayLook), gLive);
      qHz = mix(-chestLean * 1.4 + qLookTo(t, seed, 9.0) * 0.06, -chestLean * 0.8, gLive);
    }
    else if (stand || wave) {
      // Standing at ease the head looks at things, one and then another; the acts move it: a look one way and then the
      // other, a look about with the hands on the hips, back for a stretch, up at the sky, a dip to
      // the hand that settles the hat. Listening it keeps to who is talking, tilted a little, and nods.
      float turned = fract(seed * 0.618) < 0.5 ? 1.0 : -1.0;
      float idle = (1.0 - ae) * (1.0 - smoothstep(0.0, 0.05, heed));
      qHx = sin(t * 0.8 + seed) * 0.015 + qLookTo(t, seed, 5.0) * 0.16 * idle + way3.w * 0.6 - way3.z * 0.35;
      qHy = qLookTo(t, seed, 0.0) * 0.55 * idle - qSpine.z * 0.7;
      qHz = -chestLean * 1.4 + qLookTo(t, seed, 9.0) * 0.06 * idle;
      if (heed > 0.0) {
        qHx += max(0.0, heed - 0.3) * 0.26;
        qHz += smoothstep(0.06, 0.3, heed) * 0.13 * turned;
      }
      if (wave) qHz += wv * 0.08;
      if (act > 0.5 && act < 1.5) { qHy += ae * sin(gDamp * 6.28318) * 0.62 * turned; qHx += ae * 0.03; }
      else if (act < 2.5) qHy += ae * sin(gDamp * 9.0 + seed) * 0.3;
      else if (act < 3.5) qHx -= ae * 0.32;
      else if (act < 4.5) { qHx -= ae * 0.5; qHy += ae * sin(gDamp * 5.0 + seed) * 0.22; }
      else if (act < 5.5) qHx += ae * 0.14;
      else if (act < 6.5) { qHx -= ae * 0.05; qHz += ae * 0.08; }
    }
    else if (hop) { qHx = sin(t * 11.0 + seed) * 0.08; }
    else if (work) { qHx = 0.22 + sin(t * 9.0 + seed) * 0.05 * (kind < 0.5 ? 1.0 : 0.3); qHy = sin(t * 1.3 + seed) * 0.06 - qSpine.z * 0.7; qHz = -qSpine.y * 0.6; }
    // Talking, the head keeps to whoever listens, dips to the beats of what the hands say, goes over to one side for a
    // shrug, and now and then looks off for the next word.
    else if (talk) {
      float off = qLookTo(t * 1.3, seed, 3.0) * te;
      qHx = sin(t * 2.3 + seed) * 0.025 * te + ge * (gb * 0.09 - 0.02) - max(0.0, abs(off) - 0.4) * 0.14;
      qHy = off * 0.2 * (1.0 - ge) - qSpine.z * 0.75;
      qHz = sin(t * 0.9 + seed * 2.0) * 0.045 * te - chestLean * 1.4 + (say > 4.5 && say < 5.5 ? ge * lead * 0.17 : 0.0);
    }
    else if (dance) { qHx = sin(ph * 2.0) * 0.07; qHy = sin(ph) * 0.26; qHz = sin(ph) * 0.05; }
    else if (clap) { qHx = sin(ph * 2.0) * 0.05; qHy = sin(ph * 0.5 + seed) * 0.2; qHz = sin(ph * 0.5 + seed + 0.6) * 0.07; }
    else if (play) { qHx = 0.1 + sin(ph * 2.0) * 0.09; qHy = sin(ph) * 0.1; qHz = kind < 0.5 ? 0.12 : sin(ph + 0.5) * 0.05; }
    else if (reach) { qHx = -0.28 + sin(t * 1.6 + seed) * 0.05; qHy = sin(t * 0.7 + seed) * 0.12; }
    else if (throwing) { qHx = -0.05; qHy = -qSpine.z * 0.85; }
    else if (skip) { qHx = 0.12 + sin(ph * 2.0) * 0.05; }
    else if (reading) { qHx = 0.2 + sin(t * 0.25 + seed) * 0.03; qHy = sin(t * 0.6 + seed) * 0.12; }
    else if (puff) { qHx = -0.06 - draw * 0.08; qHy = (sin(t * 0.4 + seed) * 0.3) * (1.0 - draw); }
    // A sip or a bite: the head comes down to meet the hand a little, and looks about between.
    else if (sitMouth) { qHx = 0.06 + draw * 0.06; qHy = (sin(t * 0.37 + seed) * 0.25) * (1.0 - draw); }
    // Seated with nothing in hand, the head comes up out of whatever the back does and looks about.
    else if (sit) {
      qHx = -qSpine.x * 0.95 + 0.03 + qLookTo(t, seed, 5.0) * 0.14;
      qHy = qLookTo(t, seed, 0.0) * (ph > 3.5 ? 0.75 : 0.5) - qSpine.z * 0.7;
      qHz = -qSpine.y * 0.7 + qLookTo(t, seed, 9.0) * 0.1;
    }
    // At a task the head nods with the stroke and looks along the work a little.
    else if (task) { qHx = mix(tHeadAB.x, tHeadAB.y, tBeat) + sin(t * 0.7 + seed) * 0.02; qHy = sin(t * 0.4 + seed) * 0.07 - qSpine.z * 0.6; }
    // Asleep, the chin down on the chest against a trunk (the brim over the eyes), turned a
    // little to one side flat on the grass.
    else if (sleep) { qHx = kind < 0.5 ? 0.5 : 0.2; qHy = kind < 0.5 ? 0.12 : 0.45; qHz = kind < 0.5 ? 0.12 : 0.0; }
    else if (turnRope) { qHx = 0.04; qHy = sin(t * 0.9 + seed) * 0.15; }
    else if (holding) { qHx = 0.14 + sin(t * 0.8 + seed) * 0.03; qHy = sin(t * 0.5 + seed) * 0.08; }
    else { qHx = sin(t * 0.8 + seed) * 0.03; qHy = qLookTo(t, seed, 0.0) * 0.6; }
    // A stoop is the spine's now; the head comes up a little out of it to look ahead.
    qHx -= gPost * 0.05;
    if (!walk) qHx -= stoop * 0.5;
    if (gIn < 1.0) {
      qHx = mix(sin(t * 0.8 + seed) * 0.015 + qLookTo(t, seed, 5.0) * 0.16 + way3.w * 0.6 - way3.z * 0.35 - stoop * 0.5 - gPost * 0.05, qHx, gIn);
      qHy = mix(qLookTo(t, seed, 0.0) * 0.55 + weight * 0.035, qHy, gIn);
      qHz = mix(-chestLean * 1.4 + qLookTo(t, seed, 9.0) * 0.06, qHz, gIn);
    }
    // The head's own turn from the gait (it looks into a turn before the body follows).
    qHy += gHead;
  }
  if (qg > 0.5 && qg < 2.5) {
    float side = qg < 1.5 ? 1.0 : -1.0;
    // The elbow's flex.
    float elbow = 0.0;
    qPivot = ${glSide(P_SHOULDER)};
    // An arm with nothing to do (rest, as the left arm has it: ax, ay, az, elbow) hangs close by the side and plumb,
    // whatever the back does over it, the elbow easy and the forearm turned in across the thigh; no two alike, and the
    // one on the side without the weight further forward.
    float own = sin(seed * 2.7 + side * 1.9);
    float eased = max(0.0, -weight * side);
    vec4 rest = vec4(
      -0.05 + own * 0.045 - 0.075 * eased + sin(t * 0.9 + seed + side) * 0.012 - qSpine.x * 0.85,
      -(0.2 + 0.06 * own),
      0.004 + way1.z * 0.45 + side * chestLean,
      0.29 + 0.08 * own + 0.1 * eased);
    vec4 easy = vec4(0.22 + 0.12 * own, 0.08, -0.04, 0.45 + 0.14 * own);
    qGrip = easy.x;
    qWrist = easy.yz;
    qTurnIn = easy.w;
    // An arm of its owner's own: it may be carried in some way (the manner, below) and say things.
    bool mine = false;
    // iMotion.w names an arm (1 or 2) held out to a partner's hand.
    // Every motion below bends the elbow as a person's arm would. Where a hand holds a thing
    // the hand stays about where it was and only the elbow drops (the upper arm less far round, the
    // forearm further), so what is held stays in the hand; the umbrella's arm is left as it was,
    // since the canopy stands on the forearm's own angle.
    // (A hand on its way there or back is up to a half less than its number: partnerHand.)
    float grasp = qg - hold > -0.01 && qg - hold < 0.5 ? smoothstep(0.0, 1.0, 1.0 - (qg - hold) * 2.0) : 0.0;
    if (hold > 2.5 && side < 0.0) {
      // An umbrella's handle held up in front of the shoulder, steady while walking. The
      // elbow down and bent, the fist at HAND_UP (ARM_UP in walk.ts; a test holds the two together).
      qAx = ${UP.ax};
      qAy = ${UP.ay};
      qAz = ${UP.az};
      elbow = ${UP.elbow};
      qGrip = 0.95; qWrist = vec2(0.0); qTurnIn = 0.0;
    } else if (task) {
      // The task's two poses for this hand (solved with armPoint for the hand's place, and a
      // tool held in both hands has the left on its grip in both: tasks.test.ts).
      vec4 tp = side < 0.0 ? mix(tRa, tRb, tBeat) : mix(tLa, tLb, tBeatL);
      qAx = tp.x; qAy = tp.y; qAz = tp.z; elbow = tp.w;
      qGrip = side < 0.0 ? mix(tGrip.x, tGrip.y, tBeat) : tGrip.z;
      qWrist = vec2(0.0); qTurnIn = 0.0;
    } else if (sleep) {
      // Asleep, the hands folded on the belly.
      qAx = side < 0.0 ? -0.25 : -0.14;
      qAy = -side * 0.62;
      elbow = side < 0.0 ? 0.73 : 1.08;
      qGrip = 0.1; qWrist = vec2(0.1, 0.0); qTurnIn = 0.4;
    } else if (reach) {
      // Both hands up at a line, working along it a little.
      qAx = -2.17 + sin(t * 1.6 + seed + side) * 0.1;
      qAy = -side * 0.25;
      qAz = side * 0.1;
      elbow = 0.35;
      qGrip = 0.6; qWrist = vec2(0.0); qTurnIn = 0.0;
    } else if (throwing) {
      // The right arm winds back over the shoulder and snaps forward; the left points the way.
      // The throwing arm cocks at the elbow behind the head and straightens as it lets go.
      float u = fract(ph / 6.28318);
      float wind = smoothstep(0.0, 0.45, u) * (1.0 - smoothstep(0.55, 0.68, u));
      if (side < 0.0) { qAx = mix(-1.0, -2.3, wind); qAz = -0.15; elbow = mix(0.25, 1.4, wind); qGrip = 0.8 - 1.1 * smoothstep(0.58, 0.66, u); }
      else { qAx = -1.0 + wind * 0.5; qAz = 0.2; elbow = 0.25 + 0.5 * (1.0 - wind); qGrip = 0.0; }
      qWrist = vec2(0.0); qTurnIn = 0.0;
    } else if (skip) {
      // Hands low and out at the sides, the wrists turning the rope round. The elbows
      // bent, the forearms turning it.
      qAz = side * 0.5;
      qAx = -0.1 + sin(ph) * 0.1;
      qAy = cos(ph) * 0.18 * side;
      elbow = 0.75 + sin(ph) * 0.25;
      qGrip = 0.9; qWrist = vec2(0.0); qTurnIn = 0.0;
    } else if (reading || (holding && kind > 0.5)) {
      // The paper held up open before the face, a page turned now and then. A hand at
      // each edge of it (the paper is 0.088 wide, 0.083 in front), seated or standing (HOLD_PAPER).
      // Before the chest, the elbows down by the ribs (HELD.read).
      qAx = ${READ.ax} + max(0.0, sin(t * 0.3 + seed) - 0.9) * 1.2 * side;
      qAy = side * ${READ.ay};
      qAz = side * (${READ.az});
      elbow = ${READ.elbow};
      qGrip = 0.6; qWrist = vec2(0.0); qTurnIn = 0.0;
    } else if ((puff || sitPipe || sitMouth) && side < 0.0) {
      // The pipe to the mouth, then down to the chest. The elbow brings it up: the elbow
      // stays down by the ribs and the forearm stands up, the fist at the mouth.
      qAx = mix(-0.5, -1.0, draw);
      qAy = mix(0.35, 0.57, draw);
      elbow = mix(0.5, 1.69, draw);
      if (sitMouth) {
        // (What one eats is held higher in the hand than a pipe is, and has to come to the lips itself.)
        vec4 bite = ${arm4(HELD.bite)};
        qAx = mix(-0.5, bite.x, draw);
        qAy = mix(0.35, side * bite.y, draw);
        qAz = side * bite.z * draw;
        elbow = mix(0.5, bite.w, draw);
      }
      qGrip = 0.75; qWrist = vec2(0.0); qTurnIn = 0.0;
    } else if (puff) {
      // The other hand under the smoker's elbow, or by the side.
      qAx = rest.x; qAy = side * rest.y; qAz = side * rest.z; elbow = rest.w;
      mine = true;
    } else if (turnRope && side < 0.0) {
      // A big turn of the rope's end, out to the side.
      qAx = -0.9 + sin(ph) * 0.5;
      qAz = -0.3 - cos(ph) * 0.35;
      elbow = 0.35 + cos(ph) * 0.15;
      qGrip = 0.9; qWrist = vec2(0.0); qTurnIn = 0.0;
    } else if (holding) {
      // Both hands in front of the chest. A shoulder's width apart and palms up, under a
      // plank or a post or ready for a catch.
      qAx = -0.49 + sin(t * 0.8 + seed) * 0.03;
      qAy = -side * 0.07;
      elbow = 0.71;
      qGrip = 0.15; qWrist = vec2(0.0); qTurnIn = -1.2;
    } else if (walk) {
      // Opposite to the same side's leg, from the shoulder, and a beat behind the chest that carries it; the forearm
      // follows the arm (it closes as it comes forward, opens behind) and the hand the forearm, so the swing runs down
      // the arm and out at the fingers. How far, how bent and how close is the walker's own way. A long stride adds to
      // the swing only up to a fifth, so short legs at a quick walk do not march; a run pumps bent elbows, and the ease
      // of standing comes in as the walk damps away. A full hand (heldArm) keeps still: a
      // small swing at the shoulder that the elbow takes back, so a staff stays upright.
      float fw = sin(ph) * side;
      float sway = sin(t * 1.7 + seed) * gDamp;
      float full = carry ? 0.0 : side > 0.0 ? mod(heldArm, 2.0) : floor(heldArm * 0.5 + 0.01);
      if (full > 0.5) {
        // The hand stays at the place a pole is held (POLE_GRIP; ARM_FULL in walk.ts), whatever the
        // walker's posture.
        qAx = ${FULL.ax} + sway * 0.03;
        elbow = ${FULL.elbow} - fw * 0.06 * min(1.0, gAmp);
        qAz = side * 0.02;
        qGrip = 0.9; qWrist = vec2(0.0); qTurnIn = 0.0;
      } else {
        float a = ph + (side > 0.0 ? 0.0 : 3.14159265) - ${gl(WALK.armLag)} * (1.0 - gRun);
        float arm = sin(a);
        float fore = 0.5 + 0.5 * sin(a - ${gl(WALK.forearmLag)} * (1.0 - 0.7 * gRun));
        float hand = sin(a - ${gl(WALK.forearmLag + WALK.handLag)});
        float much = gArm * min(gAmp, 1.2);
        qAx = mix(rest.x, -qSpine.x * 0.85 * (1.0 - gRun) + own * 0.03, gLive) - (${gl(WALK.armForward)} + (${gl(WALK.armSwing)} + 0.42 * gRun) * arm) * much;
        elbow = mix(rest.w, way1.x + way1.y * fore * fore * (0.55 + 0.45 * gArm) + 0.95 * gRun, gLive);
        // The hand comes in toward the middle as it swings forward, as a person's does, and turns with it.
        qAy = side * mix(rest.y, -0.08 - 0.16 * (0.5 + 0.5 * arm) - 0.12 * gRun, gLive);
        qAz = side * mix(rest.z, 0.012 + way1.z + 0.05 * gRun, gLive) + chestLean * gLive;
        qGrip = mix(qGrip, way1.w + own * 0.08 + 0.45 * gRun, gLive);
        qWrist = mix(qWrist, vec2(0.06 + 0.06 * hand, 0.17 * hand * min(1.0, gArm)), gLive);
        qTurnIn = mix(qTurnIn, 0.28 + 0.3 * fore, gLive);
        mine = true;
      }
    } else if (hop) {
      qAx = -0.35;
      qAz = side * (1.85 + sin(t * 9.0 + seed) * 0.22);
      elbow = 0.85 + sin(t * 9.0 + seed + side) * 0.25;
      qGrip = -0.2; qWrist = vec2(0.0); qTurnIn = 0.0;
    } else if (dance && kind > 0.5 && (kind < 1.5 || side < 0.0)) {
      // Hands joined with the neighbors (raised as the ring closes), or the right hand up with a ribbon.
      float up = kind < 1.5 ? clamp(iGait.x, 0.0, 1.0) : 0.0;
      if (kind < 1.5) {
        qAx = mix(${RING.ax}, ${RING_UP.ax}, up);
        qAy = side * mix(${RING.ay}, ${RING_UP.ay}, up);
        qAz = side * mix(${RING.az}, ${RING_UP.az}, up);
        elbow = mix(${RING.elbow}, ${RING_UP.elbow}, up);
      } else { qAx = ${RIBBON.ax}; qAy = ${RIBBON.ay}; qAz = ${RIBBON.az}; elbow = ${RIBBON.elbow}; }
      qGrip = 0.8; qWrist = vec2(0.0); qTurnIn = 0.0;
    } else if (dance && kind > 1.5) {
      // The hand without a ribbon swings easy by the side.
      qAx = sin(ph) * 0.35;
      qAz = side * 0.24;
      elbow = 0.45 + 0.15 * sin(ph);
    } else if (dance) {
      // A jig: one hand on the hip and the other up over the head, and the other way about every other step.
      vec4 hip = ${arm4(HELD.onHip)};
      vec4 high = ${arm4(HELD.up)};
      float up = smoothstep(0.3, 0.7, 0.5 + 0.5 * sin(ph * 0.5 + side * 1.5708));
      qAx = mix(hip.x, high.x, up) + sin(ph * 2.0 + side) * 0.06;
      qAy = side * mix(hip.y, high.y, up);
      qAz = side * (mix(hip.z, high.z, up) + 0.5 * up * (1.0 - up) * 4.0);
      elbow = mix(hip.w, high.w, up) + sin(ph * 2.0 + side) * 0.12;
      qGrip = mix(0.5, -0.1, up); qWrist = vec2(0.2 * sin(ph * 2.0) * up, 0.0); qTurnIn = 0.3 * (1.0 - up);
    } else if (clap) {
      // The elbows bent, the hands meeting before the chest. Solved for the new arm, the
      // hands meet at the middle and part a shoulder's width (HELD.clapIn, clapOut).
      float pulse = 0.5 + 0.5 * cos(ph * 2.0);
      qAx = mix(${CLAP_OUT.ax}, ${CLAP_IN.ax}, pulse);
      qAy = side * mix(${CLAP_OUT.ay}, ${CLAP_IN.ay}, pulse);
      qAz = side * mix(${CLAP_OUT.az}, ${CLAP_IN.az}, pulse);
      elbow = mix(${CLAP_OUT.elbow}, ${CLAP_IN.elbow}, pulse);
      qGrip = -0.2; qWrist = vec2(0.0); qTurnIn = side * 0.2;
    } else if (play) {
      qWrist = vec2(0.0); qTurnIn = 0.0;
      qGrip = kind < 1.5 ? 0.65 : kind < 2.5 ? 0.85 : 0.5;
      if (kind < 0.5) {
        // Fiddle: the left hand holds it up at the chin, the right draws the bow.
        // The band's three instruments stand on the stage before the players (bandProps in
        // kits/festival.ts: 0.2 up and 0.06 forward in the figure's frame), so the hands go to
        // them: the left under the fiddle's body, the right drawing the bow across it from the elbow.
        // The left hand up at the fiddle's neck out to the left front at the shoulder's height,
        // the elbow under it; the bow drawn across before the chest (HELD.fiddle, bow).
        float bow = sin(ph * 4.0);
        if (side > 0.0) { qAx = ${FIDDLE.ax}; qAy = ${FIDDLE.ay}; qAz = ${FIDDLE.az}; elbow = ${FIDDLE.elbow}; }
        else { qAx = ${BOW.ax} - bow * 0.05; qAy = ${BOW.ay} + bow * 0.2; qAz = ${BOW.az}; elbow = ${BOW.elbow} - bow * 0.15; }
      } else if (kind < 1.5) {
        // Accordion: a hand on each end, the elbows out, squeezing it a little in time.
        // At the belly, the elbows bent (HELD.concertina), the hands drawing it open
        // and shut.
        qAx = ${CONCERTINA.ax};
        qAy = side * (${CONCERTINA.ay} + 0.05 * sin(ph * 2.0));
        qAz = side * (${CONCERTINA.az});
        elbow = ${CONCERTINA.elbow};
      } else if (kind < 2.5) {
        // Drum: the hands strike its skin in turn. From the elbow, and the wrist after it.
        float strike = max(0.0, sin(ph * 4.0 + (side < 0.0 ? 3.14159 : 0.0)));
        qAx = -0.67 - strike * 0.18;
        qAy = -side * 0.38;
        elbow = 1.23 + strike * 0.08;
        qWrist = vec2(0.0, 0.25 * strike);
      } else if (kind < 3.5) {
        // A lute: the left hand up the neck, the right strumming over the bowl.
        // The left elbow out and the forearm up to the nut, the right hand on the strings.
        if (side > 0.0) { qAx = -0.22; qAy = -0.02; qAz = 0.25; elbow = 1.8 + sin(ph * 2.0) * 0.05; }
        else { qAx = -0.5 + sin(ph * 4.0) * 0.03; qAy = 0.68 + sin(ph * 4.0) * 0.07; elbow = 0.7 + sin(ph * 4.0) * 0.1; }
      } else if (kind < 4.5) {
        // A recorder or a shepherd's pipe: both hands on it before the mouth, the fingers at work.
        // The left hand above the right on it, the elbows down.
        qAx = (side > 0.0 ? -0.76 : -0.69) + sin(ph * 6.0 + side) * 0.02;
        qAy = side > 0.0 ? -0.76 : 0.63;
        elbow = side > 0.0 ? 1.65 : 1.29;
      } else {
        // Whistling: the hands in the pockets, rocking on the heels.
        vec4 deep = ${arm4(IN_POCKET)};
        qAx = deep.x; qAy = side * deep.y; qAz = side * deep.z; elbow = deep.w;
        qGrip = 0.3; qWrist = vec2(${gl(IN_POCKET.wrist[0])}, ${gl(IN_POCKET.wrist[1])});
      }
    } else if (work) {
      // The four kinds of work from the elbow, in time with the body's stroke (wBeat), the hands closed on the tools.
      qWrist = vec2(0.0); qTurnIn = 0.0;
      qGrip = kind > 1.5 && kind < 2.5 && side > 0.0 ? 0.45 : kind < 0.5 && side > 0.0 ? 0.35 : 0.9;
      if (kind < 0.5) {
        // Hammer or chop: the right arm lifts the hammer by the head and brings it down from the
        // elbow; the left steadies the work.
        // (At the top the shaft stands up before the brow: no further back, or the head has it.)
        if (side < 0.0) { float up = 0.5 - 0.5 * wBeat; qAx = mix(-0.45, -1.2, up); elbow = mix(0.3, 0.8, up); qAy = 0.22; }
        else { qAx = -0.62 + wBeat * 0.04; qAy = -0.4; elbow = 0.8; }
      } else if (kind < 1.5) {
        // Dig or rake: a thrust with the arms nearly straight, then the elbows draw it back.
        qAx = -0.52 + wBeat * 0.27; qAy = -side * 0.15; elbow = 0.45 - wBeat * 0.25;
      } else if (kind < 2.5) {
        // Stir or knead: the forearms level over the bowl, going round.
        qAx = -0.5 + wBeat * 0.1; qAy = -side * 0.45 + cos(t * 6.0 + seed) * 0.3; elbow = 0.95 + cos(t * 6.0 + seed) * 0.12;
      } else {
        // Sweep or tidy: the broom goes across in front of the feet, the right arm long on it (the
        // bristles keep to the ground through the stroke) and the left hand on the handle's end.
        if (side < 0.0) { qAx = -0.62 + wBeat * 0.06; qAy = 0.5 + wBeat * 0.25; elbow = 0.38 + wBeat * 0.05; }
        else { qAx = -0.8 + wBeat * 0.2; qAy = -0.95 - wBeat * 0.1; elbow = 0.5 + wBeat * 0.25; }
      }
    } else if (sit) {
      // Seated: where the hands are is the way of sitting's (SEATS, PROPPED; HELD.sit on the thighs by the knees).
      vec4 q;
      qGrip = 0.2; qWrist = vec2(0.1, 0.0); qTurnIn = 0.5;
      if (sitLow) {
        if (ph < 0.5) {
          // (With one hand at the mouth the other rests on its knee: HELD.ground.)
          q = sitKind > 0.5 ? ${arm4(HELD.ground)} : side > 0.0 ? ${arm4(SEATS.hugL)} : ${arm4(SEATS.hugR)};
          qGrip = 0.5;
        }
        else if (ph < 1.5) {
          // (With a crust or a cup in the right hand they sit up to it, the other hand behind.)
          q = sitKind > 0.5 ? ${arm4(SEATS.crossed)} : ${arm4(PROPPED.behind)};
          if (sitKind < 0.5) { qGrip = -0.3; qWrist = vec2(${gl(PROPPED.behind.wrist[0])}, ${gl(PROPPED.behind.wrist[1])}); qTurnIn = ${gl(PROPPED.behind.turn)}; }
        }
        else if (ph < 2.5) q = ${arm4(SEATS.crossed)};
        else if (side * over > 0.0) { q = ${arm4(PROPPED.side)}; qGrip = -0.3; qWrist = vec2(${gl(PROPPED.side.wrist[0])}, ${gl(PROPPED.side.wrist[1])}); qTurnIn = ${gl(PROPPED.side.turn)}; }
        else q = ${arm4(SEATS.lapSide)};
      }
      else if (ph < 0.5) q = ${arm4(HELD.sit)};
      else if (ph < 1.5) q = ${arm4(SEATS.back)};
      else if (ph < 2.5 && sitKind < 0.5) { q = ${arm4(SEATS.elbows)}; qGrip = 0.6; }
      else if (ph < 3.5) { q = side > 0.0 ? ${arm4(SEATS.lapL)} : ${arm4(SEATS.lapR)}; qGrip = 0.5; }
      else { q = ${arm4(SEATS.edge)}; qGrip = 0.6; qTurnIn = 0.9; }
      qAx = q.x + sin(t * 0.7 + seed + side) * 0.01; qAy = side * q.y; qAz = side * q.z; elbow = q.w;
    } else {
      qAx = rest.x; qAy = side * rest.y; qAz = side * rest.z; elbow = rest.w;
      mine = true;
    }
    if (mine) {
      // A way of carrying the arms (MANNER), eased in and out by how far into it they are, over whatever they would be
      // doing. Behind, folded or clasped they ride on the chest; a hand in a pocket stays with the hip.
      if (gManner > 0.5 && gSettled > 0.0) {
        vec4 way = qMannerArm(gManner, side);
        if (way.w > -0.5) {
          // (An act of the right hand's leaves the left one where it is.)
          float into = smoothstep(0.0, 1.0, gSettled) * (act > 3.5 && side > 0.0 ? 1.0 : 1.0 - ae);
          float pocket = gManner > 1.5 && gManner < 4.5 ? 1.0 : 0.0;
          if (walk) way.x += sin(ph * 2.0 + 0.6) * 0.012 * gAmp;
          if (gManner > 1.5 && gManner < 4.5) {
            // Where the pocket is from the hand of an arm that rides on the chest, out and forward: under what the chest
            // does over the hips, and no further out for broad shoulders over narrow hips. (A hair further in than the
            // pose has it, for the thigh swings under the cloth and would bare the fingertips.)
            vec2 to = vec2(-side * (0.011 * qSpine.z - 0.0183 * qSpine.y), 0.0157 * side * qSpine.z + 0.0183 * qSpine.x);
            to -= vec2(0.003 + 0.0029 * qSh.x - 0.0032 * qSh.z, 0.001);
            // (The arm's turns that take a hand there so far and no higher: the slopes of \`IN_POCKET\`.)
            way += vec4(14.2 * to.x - 10.8 * to.y, 0.0, 8.9 * to.x + 10.4 * to.y, 7.7 * to.x - 3.7 * to.y);
          }
          qAx = mix(qAx, way.x, into);
          qAy = mix(qAy, side * way.y, into);
          qAz = mix(qAz, side * way.z, into);
          elbow = mix(elbow, way.w, into);
          qGrip = mix(qGrip, qMannerHand.x, into);
          qWrist = mix(qWrist, qMannerHand.yz, into);
          qTurnIn = mix(qTurnIn, qMannerHand.w, into);
        }
      }
      // What the hands say (GESTURE): the leading hand's alone, or both.
      if (ge > 0.0) {
        bool leads = side * lead > 0.0;
        vec4 q = vec4(0.0);
        vec4 h = vec4(-0.1, 0.0, 0.0, -1.1);
        float on = leads ? ge : 0.0;
        if (say < 1.5) { q = ${arm4(SAID.palm)}; q.w -= gb * 0.22; q.x -= gb * 0.06; }
        else if (say < 2.5) { q = ${arm4(SAID.palms)}; q.w -= gb * 0.2; q.z += gb * 0.08; on = ge; }
        else if (say < 3.5) {
          if (leads) { q = ${arm4(SAID.counts)}; q.w -= gb * 0.2; q.x += gb * 0.06; h = vec4(0.55, 0.3, 0.0, 0.6); }
          else { q = ${arm4(SAID.cupped)}; h = vec4(0.1, 0.0, 0.0, -1.3); }
          on = ge;
        }
        else if (say < 4.5) { q = ${arm4(SAID.there)}; q.x -= gb * 0.08; q.y += gb * 0.06; h = vec4(-0.05, 0.0, 0.1, -0.5); }
        else if (say < 5.5) { q = ${arm4(SAID.shrug)}; q.w += gb * 0.06; h = vec4(-0.25, -0.35, 0.0, -1.4); on = ge; }
        else if (say < 6.5) { q = ${arm4(SAID.heart)}; q.w += gb * 0.05; h = vec4(0.0, 0.15, 0.0, 0.1); }
        else { q = mix(${arm4(SAID.wide)}, ${arm4(SAID.wider)}, gb); h = vec4(-0.1, 0.12, 0.0, 0.1); on = ge; }
        qAx = mix(qAx, q.x, on);
        qAy = mix(qAy, side * q.y, on);
        qAz = mix(qAz, side * q.z, on);
        elbow = mix(elbow, q.w, on);
        qGrip = mix(qGrip, h.x, on);
        qWrist = mix(qWrist, h.yz, on);
        qTurnIn = mix(qTurnIn, h.w, on);
        // A shrug is in the shoulders.
        if (say > 4.5 && say < 5.5) qShift.y += 0.0035 * ge;
      }
      // The bundle held against the chest, both hands in to the middle: under the bundle's foot either side of it
      // (CARRY_AT), the elbows out a little from the ribs.
      if (carry) {
        qAx = mix(qAx, ${CARRY.ax} + sin(ph * 2.0) * 0.03, gRaised);
        qAy = mix(qAy, side * ${CARRY.ay}, gRaised);
        qAz = mix(qAz, side * ${CARRY.az}, gRaised);
        elbow = mix(elbow, ${CARRY.elbow}, gRaised);
        qGrip = mix(qGrip, 0.3, gRaised); qWrist *= 1.0 - gRaised; qTurnIn = mix(qTurnIn, -0.8, gRaised);
      }
      // A partner's hand: low between the two (HELD.partner), the pair swinging it on the clock they share, and let off
      // the chest's turn.
      if (grasp > 0.0) {
        qAx = mix(qAx, ${gl(HELD.partner.pose.ax)} + (walk ? sin(t * 3.4) * 0.09 * gLive : 0.0) - side * 0.85 * (qSpine.z + hips.x), grasp);
        qAy = mix(qAy, side * ${gl(HELD.partner.pose.ay)}, grasp);
        qAz = mix(qAz, side * ${gl(HELD.partner.pose.az)}, grasp);
        elbow = mix(elbow, ${gl(HELD.partner.pose.elbow)}, grasp);
        qGrip = mix(qGrip, 0.65, grasp); qWrist *= 1.0 - grasp; qTurnIn = mix(qTurnIn, 0.15, grasp);
      }
      // A greeting's right hand, laid over whatever the arm is about, by how far up it is (wv).
      if (waving && side < 0.0 && wv > 0.0) {
        float beat = sin(t * 8.5 + seed);
        // The hat raised a touch: the hand up to the brim from the elbow (as standing at ease sets
        // it straight), lifting with the nod. Solved for the new arm, the elbow out to the side
        // and the hand at the brim's front (HELD.hat in armPoses.ts).
        vec4 q = vec4(${HAT.ax} - gNod * 0.12, ${HAT.ay}, ${HAT.az}, ${HAT.elbow} - gNod * 0.1);
        vec4 h = vec4(0.55, 0.1, 0.0, 0.0);
        if (greet < 0.5) {
          // A hand up and waving to a friend. From the elbow: the upper arm lifts forward and out to the side, the
          // forearm stands up from it and rocks side to side about the upper arm, the open hand after it.
          q = vec4(-1.38 + beat * 0.03, -0.85, -0.05 + beat * 0.3, 1.5 + beat * 0.06);
          h = vec4(-0.35, 0.28 * sin(t * 8.5 + seed - 0.9), 0.05, 0.15);
        }
        qAx = mix(qAx, q.x, wv); qAy = mix(qAy, q.y, wv); qAz = mix(qAz, q.z, wv); elbow = mix(elbow, q.w, wv);
        qGrip = mix(qGrip, h.x, wv); qWrist = mix(qWrist, h.yz, wv); qTurnIn = mix(qTurnIn, h.w, wv);
      }
      // The acts of standing at ease, each eased in and out by ae from the hanging arm.
      if (ae > 0.0) {
        if (act > 1.5 && act < 2.5) {
          // Hands on hips: the arm swings back and turns about the body's upright, which carries
          // the elbow out to the side and a little back, and the elbow's bend brings the forearm in
          // to the hip.
          vec4 hip = ${arm4(HELD.onHip)};
          qAx = mix(qAx, hip.x, ae);
          qAy = mix(qAy, side * hip.y, ae);
          qAz = mix(qAz, side * hip.z, ae);
          elbow = mix(elbow, hip.w, ae);
          qGrip = mix(qGrip, 0.35, ae); qWrist = mix(qWrist, vec2(0.3, 0.0), ae); qTurnIn = mix(qTurnIn, 0.5, ae);
        } else if (act > 2.5 && act < 3.5) {
          // A stretch: both arms up and out, reaching a little more at the top.
          float top = sin(gDamp * 3.14159);
          qAx = mix(qAx, -0.3, ae);
          qAy = mix(qAy, 0.0, ae);
          qAz = mix(qAz, side * (2.4 + 0.2 * top), ae);
          elbow = mix(elbow, 0.5 - 0.3 * top, ae);
          qGrip = mix(qGrip, 0.9 - 1.1 * top, ae); qTurnIn *= 1.0 - ae;
        } else if (act > 3.5 && act < 4.5 && side < 0.0) {
          // A look at the sky: the right hand up to shade the brow. Over the eyes, the elbow
          // out (HELD.shade).
          qAx = mix(qAx, ${SHADE.ax}, ae);
          qAy = mix(qAy, ${SHADE.ay}, ae);
          qAz = mix(qAz, ${SHADE.az}, ae);
          elbow = mix(elbow, ${SHADE.elbow}, ae);
          qGrip = mix(qGrip, -0.2, ae); qTurnIn *= 1.0 - ae;
        } else if (act > 4.5 && act < 5.5 && side < 0.0) {
          // A hand to the hat, and a small tug to set it straight. At the brim (HELD.hat).
          qAx = mix(qAx, ${HAT.ax} + sin(gDamp * 22.0) * 0.05, ae);
          qAy = mix(qAy, ${HAT.ay}, ae);
          qAz = mix(qAz, ${HAT.az}, ae);
          elbow = mix(elbow, ${HAT.elbow}, ae);
          qGrip = mix(qGrip, 0.55, ae); qTurnIn *= 1.0 - ae;
        }
      }
    }
    if (gIn < 1.0) {
      // (From the way the arms were carried beside it, which is being let go of meanwhile.)
      if (gManner > 0.5 && gSettled > 0.0) {
        vec4 way = qMannerArm(gManner, side);
        if (way.w > -0.5) { rest = mix(rest, way, smoothstep(0.0, 1.0, gSettled)); easy = mix(easy, qMannerHand, smoothstep(0.0, 1.0, gSettled)); }
      }
      qAx = mix(rest.x, qAx, gIn);
      qAy = mix(side * rest.y, qAy, gIn);
      qAz = mix(side * rest.z, qAz, gIn);
      elbow = mix(rest.w, elbow, gIn);
      qGrip = mix(easy.x, qGrip, gIn);
      qWrist = mix(easy.yz, qWrist, gIn);
      qTurnIn = mix(easy.w, qTurnIn, gIn);
    }
    // What is held is built in the hand as the arm has it: the hand closes round it, and only the hand turns.
    if (!(paint > 1.5 && paint < 2.5) && !(paint > 6.5 && paint < 7.5)) { qGrip = 0.0; qWrist = vec2(0.0); qTurnIn = 0.0; }
#ifdef Q_RIG_TEST
    elbow += uRigTest.x;
#endif
    if (side > 0.0) qElbowL = elbow; else qElbowR = elbow;
    // Broad shoulders carry the arms further out; where the arm grows out of the chest it turns by degrees.
    qPivot.x += side * qShapeArm();
    qAx *= qLs; qAy *= qLs; qAz *= qLs; qShift *= qLs;
    // The shoulders rise a little with the breath.
    qShift.y += ${gl(BREATH.rise)} * qBreath;
  } else if (qg > 2.5 && qg < 4.5) {
    // Legs swing at the hip and the foot lifts as it comes through, in step with the distance walked.
    float side = qg < 3.5 ? 1.0 : -1.0;
    // P9E0: the knee's flex.
    float knee = 0.0;
    // The ankle's flex, and where the foot is carried to as it rolls (up, forward). A foot that
    // stands is kept level under its shin (planted); the walk rolls it from the heel to the toe.
    float ankle = 0.0;
    vec2 roll = vec2(0.0);
    bool planted = false;
    qPivot = ${glSide(P_HIP)};
    qAnkleP = ${glSide(RIG_PIVOTS[RIG.shoeL])};
    // A stand has a foot a little ahead and the feet a little apart, the same foot for life (ahead: 1 the left), and the
    // toes out by the owner's way of walking; the weight goes from the one to the other over feet that stay where they are.
    float ahead = fract(seed * 0.618) < 0.5 ? 1.0 : -1.0;
    vec2 stance = vec2(side * ahead > 0.0 ? -0.075 : 0.05, side * 0.03);
    qFootTurn = side * way2.z * 1.3;
    if (walk) {
      // The leg's path through the cycle (qLeg, walk.ts): on the ground it turns back evenly as
      // the body passes over it, so the foot stays where it landed; in the air the knee folds, leads
      // the foot through and straightens for the heel's strike. The right heel strikes at a quarter
      // turn of the phase, the left at three quarters.
      float lc = fract(ph * 0.15915494 + (side > 0.0 ? 0.25 : 0.75));
      vec3 lg = qLeg(lc, gSwing, gLive, gRun);
      // How high the knee comes through is the walker's own way (foldKnee in walk.ts).
      if (lc >= ${gl(WALK.duty)} - ${gl(WALK.dutyRun)} * gRun) {
        float less = lg.y * (1.0 - way2.y);
        lg.y -= less;
        lg.x += less * ${gl(WALK.kneeLead)};
      }
      // And how bent the knees are all through it (bendLeg; the client lets the hips down by the same).
      // (And as it damps away the leg without the weight eases, as standing at ease has it.)
      float give = way3.y * (0.4 + 0.6 * gLive) + 0.4 * max(0.0, -weight * side);
      lg.y += give;
      lg.x -= give * Q_SHIN_SHARE;
      qAx = lg.x;
      knee = lg.y;
      qShift = vec3(0.0, lg.z, 0.0);
      // The foot through the step (walk.ts): level on the ground, the toe up a little as the
      // heel strikes, the heel up as the toe pushes off, about the heel and the ball of the foot; a heavy walker's
      // comes down flat.
      float still = give * (1.0 - Q_SHIN_SHARE) + stance.x * gDamp;
      vec3 ft = qFootRoll(lc, gSwing, lg.x + lg.y + stance.x * gDamp, gLive, gRun, way2.x, still);
      ankle = ft.x;
      roll = ft.yz;
      // The client turns the whole figure with the pelvis: the legs are turned back out of it (their feet with them),
      // and set back under hips that go over the standing foot. A little of the stand's stance as the walk damps away.
      qAy = -hips.x;
      qAx += -side * hips.x * Q_HIP_X / Q_HIP + stance.x * gDamp;
      qAz = -qBody.x / Q_HIP + side * way2.w * gLive + stance.y * gDamp;
      qFootTurn = side * way2.z * (1.0 + 0.3 * gDamp);
    } else if (atEase) {
      // Standing at ease, the leg without the weight eases: its knee gives and the thigh comes
      // forward by the shin's share, so the foot stays where it stands.
      knee = 0.4 * max(0.0, -weight * side) + way3.y * 0.4;
      qAx = stance.x - knee * Q_SHIN_SHARE;
      // The hips shifted over the standing leg (qBody), the legs slant back to the feet.
      qAz = -weight * ${gl(Number((STAND_HIP.shift / RIG_PIVOTS[RIG.legL][1]).toFixed(4)))};
      qAz += stance.y;
      planted = true;
    } else if (work) {
      // Upright under the bowed back (see wLean), the knees giving a little with the stroke.
      knee = 0.14 + (kind > 0.5 && kind < 1.5 ? 0.16 + wBeat * 0.12 : wBeat * 0.05);
      qAx = -wHip - knee * Q_SHIN_SHARE;
      // The feet apart and the left one ahead, as for a stroke, under hips that go over with it.
      qAx += side > 0.0 ? -0.1 : 0.1;
      qAz = -qBody.x / Q_HIP + side * 0.06;
      planted = true;
    } else if (task) {
      // The same under a task's bow, the knees by its table.
      knee = mix(tKneeAB.x, tKneeAB.y, tBeat);
      qAx = -wHip - knee * Q_SHIN_SHARE;
      qAx += side > 0.0 ? -0.07 : 0.07;
      qAy = -feetBack;
      qAz = -qBody.x / Q_HIP + side * 0.05;
      planted = true;
    } else if (sleep) {
      // The client lays the body back by SLEEP_LEAN; the legs lie out along the ground (against
      // a trunk they turn forward by the rest of a right angle), the feet a little apart.
      ${sleepLegsGlsl()}
      ankle = 0.25;
    } else if (hop) {
      // A jump with the knees: a small crouch on the ground and the feet tucked up at the top
      // (air is the client's own hop height, poseBody in its gait.ts).
      float air = abs(sin(t * 5.5 + seed));
      knee = 0.22 + 0.85 * air;
      qAx = -0.08 - 0.42 * air;
      qShift = vec3(0.0, 0.006 * air, 0.0);
      // The toes point down in the air and come level to land.
      ankle = 0.75 * air - (qAx + knee) * (1.0 - air);
    } else if (dance) {
      // A step and a kick, alternating, one foot always on the ground. The kicking leg's knee
      // bends as it lifts.
      // (Hand in hand, or with a ribbon, the step is a small one: a jig's would have them in each other's way.)
      float kick = max(0.0, -cos(ph) * side);
      qAx = sin(ph) * side * (kind > 0.5 ? 0.34 : 0.38) - kick * 0.24;
      knee = 0.08 + kick * 0.75;
      qShift = vec3(0.0, kick * 0.014, 0.0);
      // The standing foot level, the kicking one pointed.
      ankle = mix(-(qAx + knee), 0.45, min(1.0, kick * 2.0));
    } else if (sit) {
      // Seated, the legs come forward off the edge of the bench and swing a little. P9E0: the
      // thighs level and the knees bent, so the shins hang down over the edge.
      // On the ground the knees come up and the soles rest on it.
      // At the new hip and knee: on a bench the thighs lie near level on the seat (dipping
      // 0.06 to the knee) and the shins hang near upright, swinging a little; on the ground the
      // knees come up and the feet are drawn in, flat.
      if (sitLow) { qAx = -2.5; knee = 1.864 + sin(t * 0.5 + seed + side) * 0.02; qAz = side * 0.07; }
      else { qAx = -1.51; knee = 1.54 + sin(t * 2.1 + seed + side) * 0.06; qAz = side * 0.03; }
      // The soles level, on the ground or over it.
      planted = true;
      if (sitLow && ph > 0.5) {
        planted = false;
        if (ph < 1.5) {
          // Out in front, one ankle over the other, the toes up and falling outward.
          qAx = side * ahead > 0.0 ? -1.71 : -1.64;
          knee = 0.09 + sin(t * 0.6 + seed) * 0.02;
          qAy = -side * 0.17;
          ankle = 0.22 + sin(t * 1.1 + seed + side) * 0.05;
          qFootTurn = side * 0.35;
        } else if (ph < 2.5) {
          // Cross-legged: each thigh out to its side along the grass and the shin back in under the other's.
          qAx = side * ahead > 0.0 ? -2.5 : -2.3;
          qAz = -side * 1.46;
          knee = side * ahead > 0.0 ? 2.36 : 2.24;
          ankle = 0.9;
          qFootTurn = 0.0;
        } else {
          // Both legs folded to one side, one over the other, the feet behind.
          qAx = side * over > 0.0 ? -1.0 : -0.78;
          qAz = over * (side * over > 0.0 ? -1.5 : -1.56);
          knee = side * over > 0.0 ? 2.1 : 2.0;
          ankle = 0.9;
          qFootTurn = 0.0;
        }
      } else if (!sitLow && ph > 0.5) {
        if (ph < 1.5) {
          // Leaning back, the feet further out.
          qAx = -1.47;
          knee = (side * ahead > 0.0 ? 1.12 : 1.3) + sin(t * 0.6 + seed) * 0.02;
        } else if (ph < 2.5) {
          // The elbows on the knees, the feet drawn a little back and apart.
          knee = 1.66;
          qAz = side * 0.05;
          qAy = side * 0.16;
        } else if (ph < 3.5) {
          // The ankles crossed under the seat, one shin before the other.
          knee = side * ahead > 0.0 ? 1.5 : 1.74;
          qAy = -side * 0.24;
          qAz = 0.0;
        } else {
          // A child's feet, that do not reach the ground, swinging one after the other.
          float swing = sin(t * 3.4 + seed + (side > 0.0 ? 0.0 : 2.7));
          knee = 1.34 + swing * 0.34;
          planted = false;
          ankle = 0.3 + 0.15 * swing;
        }
      }
    } else if (clap) {
      qShift = vec3(0.0, max(0.0, sin(ph * 4.0)) * 0.006, 0.0);
      qAz = stance.y;
      planted = true;
    }
    else if (skip) {
      // The feet tuck up on each jump (the body's lift is in the instance matrix).
      // The knees do the tucking.
      float up = max(0.0, sin(ph));
      qAx = -0.4 * up;
      knee = 0.12 + 0.85 * up;
      qShift = vec3(0.0, up * 0.006, 0.0);
      ankle = 0.6 * up - (qAx + knee) * (1.0 - up);
    } else if (throwing) {
      // The left foot forward, as for a throw with the right hand, the knees a little bent.
      knee = 0.18;
      qAx = (side > 0.0 ? -0.24 : 0.13) - knee * Q_SHIN_SHARE;
      qAz = stance.y;
      planted = true;
    } else {
      qAx = stance.x;
      qAz = stance.y;
      planted = true;
    }
    if (gIn < 1.0) {
      float give = 0.4 * max(0.0, -weight * side) + way3.y * 0.4;
      qAx = mix(stance.x - give * Q_SHIN_SHARE, qAx, gIn);
      qAy *= gIn;
      qAz = mix(stance.y - weight * ${gl(Number((STAND_HIP.shift / RIG_PIVOTS[RIG.legL][1]).toFixed(4)))}, qAz, gIn);
      knee = mix(give, knee, gIn);
      qShift *= gIn;
      qAx -= fold;
      knee += fold * 2.0;
      vec3 ft = qFootHold(qAx + knee);
      ankle = mix(ft.x, ankle, gIn);
      roll = mix(ft.yz, roll, gIn);
      qFootTurn = mix(side * way2.z * 1.3, qFootTurn, gIn);
    }
#ifdef Q_RIG_TEST
    knee += uRigTest.y;
#endif
    if (planted) {
      vec3 ft = qFootHold(qAx + knee);
      ankle = ft.x;
      roll = ft.yz;
    }
    if (side > 0.0) { qKneeL = knee; qAnkleL = ankle; } else { qKneeR = knee; qAnkleR = ankle; }
    if (qFoot > 0.5) {
      qFootBend = ankle * qFootShare;
      qFootTurn *= qFootShare;
      qShift += vec3(0.0, roll * qFootShare);
    }
    qPivot.x += side * qShapeLeg();
    qAnkleP.x += side * qShapeLeg();
    qAx *= qLs; qAy *= qLs; qAz *= qLs; qShift *= qLs;
  } else if (qg > 4.5 && qg < 5.5) {
    // What hangs from the back of the head (a braid, a tail of hair); it rides the head and
    // hangs about 0.012 clear of the back. A gentle lag behind the head and nothing more: it
    // only ever swings out from the back (a positive turn), a little with each step and each hop,
    // with a small side to side on a walk, and the walk's share fades with its damp.
    qPivot = ${glv(RIG_PIVOTS[RIG.ears])};
    float still = 0.012 + sin(t * 1.1 + seed) * 0.01;
    if (walk) {
      qAx = mix(still, 0.03 + (0.5 + 0.5 * sin(ph * 2.0)) * (0.05 + 0.07 * gRun), gLive);
      qAz = sin(ph) * 0.07 * gAmp;
    } else if (hop) qAx = 0.08 + sin(t * 11.0 + seed) * 0.07;
    else if (dance) { qAx = 0.05 + sin(ph * 2.0) * 0.04; qAz = sin(ph) * 0.1; }
    else if (talk) qAx = still + 0.01 + sin(t * 3.0 + seed) * 0.012;
    else qAx = still;
  } else if (qg > 5.5 && qg < 6.5) {
    // Cloth. What hangs from the waist (a skirt, an apron, a coat's skirts, a cloak's fall: HEM_Y in the wardrobe) is
    // laid round the legs (hem.ts), which qRigSetup has asked for; here it is told how it swings, by the motion.
    float wind = sin(t * 0.9 + seed) * 0.02 + sin(t * 2.3 + seed * 1.7) * 0.008;
    if (position.y < ${gl(HEM_LINE)}) {
      qHemOn = 1.0;
      qHemSkirt = qShSkirt;
      qHemThick = (1.0 + ${gl(FIGURE_SHAPE.legThick)} * qSh.w + 0.06 * qSh.z) * (qShSkirt > 0.5 ? ${gl(HEM.stocking)} : 1.0);
      if (!qShOn) qHemThick = 1.0;
      qHemFull = qShSkirt > 0.5 ? 0.24 * (fract(seed * 0.618) - 0.42) : 0.0;
#ifdef Q_RESIDENT_NEAR
      qHemOver = ${gl(HEM.over.near)};
#else
      qHemOver = ${gl(HEM.over.full)};
#endif
      qHemSway = vec4(wind * 0.06, 0.0, wind * 0.7, 0.0);
      qHemWay = vec4(0.0, 0.0, -1.0, 0.0);
      if (walk) {
        qHemSway += qHemWalk(ph, gAmp, gRun, gDamp);
        // (Heavy cloth goes round with the hips by half as much.)
        if (rig > ${gl(RIG.tail + 0.15)} && rig < ${gl(RIG.tail + 0.35)}) qHemSway.z *= 0.5;
        qHemWay.w = gSwing * abs(sin(ph - 0.75));
      } else if (sit) qHemWay = vec4(sitLow && ph > 1.5 ? 3.0 : 1.0, 0.0, sitLow ? ${gl(HEM.ground)} - qBody.y : -1.0, 0.0);
      else if (sleep) qHemWay.x = 2.0;
      else if (work || task) {
        // Bowed, it hangs from the hips and not from the back; the stroke stirs it.
        qHemWay.y = -wHip;
        qHemSway.xz += vec2(0.002, 0.05) * (work ? wBeat : 2.0 * tBeat - 1.0);
      } else if (hop || skip) {
        // Going up it is drawn in; coming down it fills.
        float up = hop ? sin(t * 11.0 + seed * 2.0) : cos(ph) * step(0.0, sin(ph));
        qHemSway.w += 0.05 - 0.2 * up;
        qHemSway.z += sin(ph + seed) * 0.05;
      } else if (dance) {
        // A jig has the hips in it, and the skirt goes round after them and out.
        float jig = kind < 0.5 ? 1.0 : 0.45;
        qHemSway += vec4(0.013 * sin(ph - 0.9), 0.0, -0.42 * sin(ph - 1.1), 0.17 + 0.12 * cos(2.0 * ph - 1.2)) * jig;
      } else if (clap || play) qHemSway.xz += vec2(0.003, 0.07) * sin(ph - 0.7);
    } else {
      // The ends of a scarf hang from the neck: they swing off the chest and to the side with the step, a beat late.
      float off = position.z < 0.0 ? 1.0 : -1.0;
      qPivot = vec3(0.0, ${gl(FIGURE.neck)}, 0.0);
      qAz = wind * 1.6;
      qAx = off * (0.02 + abs(wind));
      if (walk) {
        qAz += (0.1 + 0.05 * gRun) * gAmp * sin(ph - 0.8);
        qAx += off * (0.05 + 0.05 * sin(2.0 * ph - 0.9) + 0.22 * gRun) * gAmp;
      } else if (hop || skip || dance) {
        qAz += 0.12 * sin(ph - 0.8);
        qAx += off * (0.1 + 0.08 * sin(hop ? t * 11.0 + seed * 2.0 : 2.0 * ph - 0.9));
      }
    }
  }
  // P9E0: the vertex's own joint (the pivots are RIG_PIVOTS 9 to 12 in rig.ts): an elbow turns the
  // forearm forward (a negative turn about x), a knee the shin backward.
  if (qJw > 0.0) {
    if (qg < 1.5) { qJoint = ${glv(RIG_PIVOTS[RIG.forearmL])}; qBend = -qElbowL; }
    else if (qg < 2.5) { qJoint = ${glv(RIG_PIVOTS[RIG.forearmR])}; qBend = -qElbowR; }
    else if (qg < 3.5) { qJoint = ${glv(RIG_PIVOTS[RIG.shinL])}; qBend = qKneeL; }
    else { qJoint = ${glv(RIG_PIVOTS[RIG.shinR])}; qBend = qKneeR; }
    qJoint.x += sign(qJoint.x) * (qArmy > 0.5 ? qShapeArm() : qShapeLeg());
    qBend *= qJw;
  }
}
void qRigSetup() {
  qHemOn = 0.0;
  if (rig > 5.5 && rig < 6.5 && position.y < ${gl(HEM_LINE)}) {
    qRigSetAs(3.0);
    qHemL = vec4(qAx, qKneeL, qAz, qAy);
    qHemUp.x = qShift.y;
    qRigSetAs(4.0);
    qHemR = vec4(qAx, qKneeR, qAz, qAy);
    qHemUp.y = qShift.y;
  }
  // What lies over the shoulders goes with the arms under it, the more the further out it is, and hangs free below them.
  // (A shawl all of it, to its fringe; a cloak ever less on the way down.)
  float qOver = rig > 0.25 && rig < 0.45 ? smoothstep(0.016, 0.036, abs(position.x)) * (rig > 0.35 ? 1.0 : smoothstep(0.13, 0.196, position.y)) * (1.0 - smoothstep(0.2168, 0.2196, position.y)) : 0.0;
  qRigSetAs(qOver > 0.02 ? (position.x > 0.0 ? 1.0 : 2.0) - ${gl(LIMB_SPAN)} * (1.0 - 0.85 * qOver) : rig);
  // (But what lies on the back is not drawn through her by an arm that comes forward, nor the breast's by one that goes back.)
  if (qOver > 0.02) qAx *= 1.0 - 0.9 * smoothstep(0.0, 0.013, qAx < 0.0 ? -position.z : position.z);
}
// A child's face on the grown-up's head. A child's head is the same mesh scaled up
// about its neck (the scale in iFur.z says who is one), so its face is reshaped here instead of in a
// mesh of its own (no new draw): the eyes bigger and a little lower on the face, the brows finer, the
// nose smaller, the cheeks rounder, and the jaw and chin drawn in and up.
vec3 qChildFace(vec3 p, float kid) {
  float ax = abs(p.x);
  float f = kid * smoothstep(${gl(HEAD_CZ + 0.006)}, ${gl(HEAD_CZ + 0.011)}, p.z) * (1.0 - smoothstep(0.0118, 0.0136, ax));
  if (f > 0.0) {
    if (paint > 2.5 && paint < 3.5 && p.y > ${gl(FACE.browY - 0.0027)} && p.y < ${gl(FACE.browY + 0.0013)})
      p.y = ${gl(FACE.browY - 0.0009)} + (p.y - ${gl(FACE.browY - 0.0009)}) * mix(1.0, 0.6, f);
    float zf = ${gl(HEAD_CZ + 0.0183)};
    if (ax < 0.005 && p.y > ${gl(FACE.noseY - 0.0028)} && p.y < ${gl(FACE.noseY + 0.0096)} && p.z > zf) {
      p.z = zf + (p.z - zf) * mix(1.0, 0.5, f);
      p.x *= mix(1.0, 0.76, f);
    }
    vec2 d = vec2(ax - ${gl(FACE.eyeX)}, p.y - ${gl(FACE.eyeY)});
    d *= 0.28 * f * (1.0 - smoothstep(0.7, 1.0, length(d / vec2(0.0046, 0.0036))));
    p.x += sign(p.x) * d.x;
    p.y += d.y - 0.0012 * f * smoothstep(${gl(FACE.noseY + 0.0001)}, ${gl(FACE.noseY + 0.0041)}, p.y) * (1.0 - smoothstep(${gl(FACE.browY + 0.0013)}, ${gl(FACE.browY + 0.0033)}, p.y));
    vec2 c = vec2(ax - 0.0096, p.y - ${gl(FACE.noseY - 0.0012)}) / 0.0042;
    p.z += 0.0007 * f * exp(-dot(c, c));
  }
  if (paint > 1.5 && paint < 2.5) {
    float t = kid * (1.0 - smoothstep(0.229, 0.24, p.y));
    p.x *= 1.0 - 0.12 * t;
    p.y += (${gl(FACE.mouthY + 0.0007)} - p.y) * 0.14 * t;
  }
  return p;
}
#ifdef Q_RESIDENT_NEAR
${expressionGlsl()}
#endif
${FACE_MOVE}
// Where a hem's vertex is laid (\`p\` it on its wearer's build, \`rest\` it as it is made), and which way its cloth faces there.
vec3 qHemLaid(vec3 p, vec3 rest) {
  return qHem(p.x, p.y, p.z, rest.x, rest.y, rest.z, qShapeLeg(), rig - 6.0);
}
vec3 qHemN(vec3 n) {
  vec3 t = normalize(abs(n.y) < 0.9 ? cross(n, vec3(0.0, 1.0, 0.0)) : cross(n, vec3(1.0, 0.0, 0.0)));
  // (Felt for away from the middle: where a coat opens, the cloth across the gap goes with the other leg.)
  float own = position.x < 0.0 ? -1.0 : 1.0;
  if (t.x * own < 0.0) t = -t;
  vec3 b = cross(n, t);
  vec3 q = position + t * 0.0008;
  vec3 r = position + b * 0.0008;
  if (r.x * own < 0.0) r.x = position.x;
  vec3 o = qHemLaid(qShapeAt(position, 0.0, 0.0, 1.0), position);
  vec3 m = cross(qHemLaid(qShapeAt(q, 0.0, 0.0, 1.0), q) - o, qHemLaid(qShapeAt(r, 0.0, 0.0, 1.0), r) - o);
  // (Spread on the grass its face is up, whatever a fold does there.)
  if (qHemWay.x > 2.5 && dot(m, vec3(0.3 * n.x, 1.0, 0.3 * n.z)) < 0.0) m = -m;
  if (dot(m, m) <= 1e-20) return n;
  // Hanging, its light stirs less than the cloth does, a coat's least of all: low sun along a front that swings a little
  // at every step would have half of it now lit and now not.
  float calm = qHemWay.x > 0.5 ? 0.0 : rig > ${gl(RIG.tail + 0.15)} && rig < ${gl(RIG.tail + 0.35)} ? 0.6 : 0.25;
  return normalize(mix(normalize(m), n, calm));
}
vec3 qRigPoint(vec3 p) {
#ifdef Q_RESIDENT_NEAR
  if (qHb > 0.5 && paint > 1.5 && paint < 6.5) {
    qExpression(iMotion.x, floor(iMotion.w * 0.25 + 0.01), iMotion.y, uTime, iMotion.z, iGait.x - 2.0 * floor(iGait.x * 0.5 + 0.001), iGait.z - 4.0 * floor((iGait.z + 2.0) * 0.25), qBeat);
    p += qFace(position) - position;
  }
#endif
  if (qHb > 0.5 && iFur.z > 1.5) {
    vec3 hs = qUnpackScale(iFur.z);
    // A plait on a head scaled about its neck would stand that much further off the back: below the
    // nape it keeps the body's own depth.
    if (qPlait > 0.5) {
      float nz = ${gl(RIG_PIVOTS[RIG.head][2])};
      p.z = nz + (p.z - nz) * mix(1.0, 1.0 / hs.z, 1.0 - smoothstep(0.225, 0.2405, p.y));
    }
#ifndef Q_RESIDENT_NEAR
    else if (hs.y > 1.22) p = qChildFace(p, smoothstep(1.22, 1.29, hs.y));
#endif
  }
  // (Under a skirt's band there is no belt to be seen: it is drawn in out of sight.)
  if (qTrunk > 0.5 && qShSkirt > 0.5 && paint < 0.5 && rig < 0.05 && p.y > 0.153 && p.y < 0.1692) p.xz *= 0.78;
  if (qHb < 0.5) p = qShapeAt(p, qArmy, qLeggy, qLs);
  if (qHemOn > 0.5) p = qHemLaid(p, position);
  if (qArmy > 0.5 && qJw > 0.99) p = qHand(p, position.y);
  if (qFoot > 0.5) p = qBendX(qToes(p - qAnkleP), qFootBend) + qAnkleP;
  if (qJw > 0.0) p = qBendX(p - qJoint, qBend) + qJoint;
  p = qRot(p - qPivot) + qPivot + qShift;
  if (qArmy > 0.5 && qLs < 1.0) p.y += qShapeRise(qAx / qLs, qAz / qLs, qLs);
  if (qHb > 0.5) {
    // (A hat is scaled about its seat by its instance: it turns as it will be, so it keeps its place on the head.)
    vec3 H = iFur.z > 1.5 ? qUnpackScale(iFur.w) : vec3(1.0);
    p = (qHead(H * (p - ${P_SEAT}) + ${P_SEAT} - ${P_NECK}) + ${P_NECK} - ${P_SEAT}) / H + ${P_SEAT};
  }
  // The breath: the chest swells forward from the back and rises, and carries the neck and the
  // head up with it; what is worn close on the chest goes with it, what is held out before it does not.
  if (qBreath > 0.0) {
    // (Where a sleeve grows out of the chest it swells by what is left of the chest in it; it rises with its arm.)
    float chest = qTrunk > 0.5 ? 1.0 : qArmy * (1.0 - qLs);
    if (chest > 0.0) {
      float up = smoothstep(${gl(FIGURE.waist)}, ${gl(FIGURE.chest)}, position.y);
      float close = (1.0 - smoothstep(0.03, 0.045, abs(position.z))) * (1.0 - smoothstep(0.045, 0.06, abs(position.x)));
      p.z += (p.z + ${gl(BREATH.back)}) * ${gl(BREATH.swell)} * qBreath * up * close * chest * (1.0 - smoothstep(${gl(FIGURE.shoulderY)}, ${gl(FIGURE.neck)}, position.y));
      p.y += qTrunk * ${gl(BREATH.rise)} * qBreath * up * close;
    } else if (qHb > 0.5) p.y += ${gl(BREATH.rise)} * qBreath;
  }
  if (qSw > 0.0 && qSpine != vec3(0.0)) {
    if (qHb > 0.5 && iFur.z > 1.5) {
      // The instance matrix scales a head about its neck (S) and a hat about its seat on that (H):
      // the spine turns the head where the body's frame has it, so through that scale and back.
      vec3 S = qUnpackScale(iFur.z);
      vec3 L = S * qUnpackScale(iFur.w);
      vec3 a = ${P_NECK} - S * ${P_NECK} + (S - L) * ${P_SEAT};
      p = (qSpineTurn(L * p + a - ${P_SPINE}, 1.0) + ${P_SPINE} - a) / L;
    } else p = qSpineTurn(p - ${P_SPINE}, qSw) + ${P_SPINE};
  }
  // (A head, and a hat on it, is about to be scaled about its neck by the instance: the shift is the body's.)
  if (qHb > 0.5 && iFur.z > 1.5) return p + qBody / (qUnpackScale(iFur.z) * qUnpackScale(iFur.w));
  return p + qBody;
}
vec3 qRigNormal(vec3 n) {
#ifdef Q_RIG_TEST
  // (Added here, not where the point is: the normal is asked for first.)
  qGrip += uRigHand.x; qWrist += uRigHand.yz; qTurnIn += uRigHand.w;
#endif
  if (qHemOn > 0.5) n = qHemN(n);
  else if (qHb < 0.5) n = qShapeN(position, n, qArmy, qLeggy, qLs);
  if (qArmy > 0.5 && qJw > 0.99) n = qHandN(n, position.y);
  if (qFoot > 0.5) n = qBendX(qToes(n), qFootBend);
  if (qJw > 0.0) n = qBendX(n, qBend);
  n = qRot(n);
  if (qHb > 0.5) n = qHead(n);
  return qSw > 0.0 ? qSpineTurn(n, qSw) : n;
}
`;

const RESIDENT_COLOR_VERTEX = /* glsl */ `
#ifdef Q_RESIDENT_SNOW
  // Snow settles on clothes (hats, shoulders) at half the roofs' strength, never on fur, faces or ears.
  vQResSnow = (paint > 0.5 && paint < 1.5) ? ${RESIDENT_SNOW_CLOTH.toFixed(2)} : 0.0;
#endif
  vColor = vec4( 1.0 );
#ifdef USE_COLOR
  vColor.rgb *= color.rgb;
#endif
  // The two tints (skin, and hair or the legs' cloth), each with a switch in its sign (packFur).
  float qTintA = iFur.x < 0.0 ? -iFur.x - 1.0 : iFur.x;
  float qTintB = iFur.y < 0.0 ? -iFur.y - 1.0 : iFur.y;
  vec3 qCloth = vec3(1.0);
#ifdef USE_INSTANCING_COLOR
  qCloth = instanceColor.rgb;
#endif
  // Paint 1 is the instance color (clothes); 2 the skin, 3 the second tint, and between them a soft
  // blend; 4 to 6 a head's switched hair (a beard, a mustache, the crown); 7 a body's forearm (a
  // sleeve when the skin tint is flagged, bare otherwise); 8 its waistcoat (the second tint when that
  // one is flagged, the shirt otherwise); 9 and 10 the far figure's hair and legs, the two halves of
  // its second tint (packFurPair).
  if (paint < 0.5) vColor.rgb *= qLeather();
  else if (paint < 1.5) vColor.rgb *= qCloth;
  else if (paint > 1.5 && paint < 3.5) vColor.rgb *= mix(qFur(qTintA), qFur(qTintB), clamp(paint - 2.0, 0.0, 1.0));
  else if (paint > 3.5 && paint < 6.5) vColor.rgb *= qFur(qTintB);
  else if (paint > 6.5 && paint < 7.5) vColor.rgb *= iFur.x < 0.0 ? qCloth : qFur(qTintA);
  else if (paint > 7.5 && paint < 8.5) vColor.rgb *= iFur.y < 0.0 ? qFur(qTintB) : qCloth;
  else if (paint > 8.5) {
    float qHair = floor(qTintB / 4096.0);
    vColor.rgb *= qFurHalf(paint < 9.5 ? qHair : qTintB - qHair * 4096.0);
  }
#ifndef Q_RESIDENT_NEAR
  // The pen is lifted in a skirt's folds, and off cloth that is spread on the grass.
  if (rig > 5.5 && rig < ${gl(RIG.tail + 0.05)} && position.y < ${gl(HEM_LINE)}) {
    vec2 qPleat = qFoldAt(atan(position.x, position.z), (${gl(FIGURE.hipY + 0.012)} - position.y) / ${gl(FIGURE.hipY + 0.012 - HEM.foot)});
    vColor.a = qFoldPen(cos(qPleat.x), qPleat.y);
  }
  if (qHemOn > 0.5 && qHemWay.x > 2.5) vColor.a *= 0.25;
#endif
  // Some skirts have a band at the foot, dark or pale (SKIRT_BAND in hem.ts).
  if (rig > ${gl(RIG.tail + SKIRT_BAND / 2)} && rig < ${gl(RIG.tail + SKIRT_BAND * 1.5)}) {
    float qBand = fract(iMotion.z * 0.3771 + 0.13);
    if (qBand < 0.24) vColor.rgb *= vec3(0.5, 0.46, 0.55);
    else if (qBand < 0.42) vColor.rgb = mix(vColor.rgb, color.rgb * vec3(0.86, 0.78, 0.62), 0.72);
  }
`;

// A head's switched hair (a beard, a mustache, the crown: paint 4, 5, 6) is worn when the head's
// instance color says so (r, g, b; a head has no cloth of its own); otherwise its vertices fold to one
// point inside the head, so one head mesh serves the bearded and the bare, the thatched and the thin.
const RESIDENT_SWITCH_VERTEX = /* glsl */ `
#ifdef USE_INSTANCING_COLOR
  if (paint > 3.5 && paint < 6.5) {
    float qWorn = paint < 4.5 ? instanceColor.r : paint < 5.5 ? instanceColor.g : instanceColor.b;
    if (qWorn < 0.5) transformed = ${glv(HEAD_FOLD)};
  }
${HATTED}#endif
`;

/** Translucent material for placement ghosts, tinted valid or invalid. */
export function createGhostMaterial(valid: boolean): MeshBasicMaterial {
  return new MeshBasicMaterial({
    color: valid ? palette.ghostValid : palette.ghostInvalid,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  });
}

// ---------------------------------------------------------------- The lean kit material

/**
 * The uniforms the lean kit material reads. Pass shared `{ value }` objects (the client binds the
 * world env's, so one change reaches every material without a recompile).
 */
export interface KitSurfaceUniforms {
  /** The pattern array (patterns.ts), shared with the ground shader. */
  uPat: { value: DataArrayTexture };
  /** Per surface id: 1 / scale, mapping (0 facade, 1 roof, 2 top), strength, accent mix. */
  uSurf: { value: Vector4[] };
  /** Per surface id: the accent color (linear). */
  uSurfAccent: { value: Color[] };
  /** Per surface id: snow hint (how much of the pattern shows through snow), foliage (season tint). */
  uSurfExtra: { value: Vector4[] };
  /** Global pattern strength, 0 (flat colors) to 1. */
  uPatternK: { value: number };
  /** How much of what the years leave shows on walls and roofs (`qPatina`), 0 (and its reads are not made) to 1. */
  uYears?: { value: number };
  /** Grass flower dots, 0 to 1. */
  uFlowerK: { value: number };
  /** Meadow patches on grass (linear). */
  uMeadow: { value: Color };
  /** The horizon and the top of the sky, for the fresnel on glass and water. */
  uSky: { value: Color };
  uSkyTop: { value: Color };
  /** Towards the sun, and its color, for the glint. */
  uSunDir: { value: Vector3 };
  uSunColor: { value: Color };
  /** Snow cover on upward faces, 0 to 1 (winter), and its color. */
  uSnow: { value: number };
  uSnowColor: { value: Color };
  /**
   * How the snow lies: x how deep (0 a dusting to 1), y how far the sun has taken it off the south sides,
   * z how trodden the streets are (the ground's), w how new it is. Absent, it is deep and even.
   */
  uSnowLie?: { value: Vector4 };
  /** Season tint multiplied into foliage surfaces (grass, leaf, field). */
  uSeasonTint: { value: Color };
  /** Wind sway on leaf and flower surfaces: strength and its clock (static time). */
  uSway: { value: number };
  uSwayTime: { value: number };
  /** How far the night has come, 0 to 1, for the curtains behind window glass (panes.ts); day when absent. */
  uPaneNight?: { value: number };
}

/** Snow shows a hint of courses on these roofs (C5E can tune it per surface). */
const SNOW_HINT: Partial<Record<number, number>> = {
  [SURFACE.thatch]: 0.35,
  [SURFACE.slate]: 0.3,
  [SURFACE.tile]: 0.25,
  [SURFACE.cobble]: 0.2,
  [SURFACE.flags]: 0.2,
};
/** Surfaces the season tint reaches. */
const FOLIAGE = new Set<number>([SURFACE.grass, SURFACE.leaf, SURFACE.field]);

/** The surface table as uniform arrays (from surface.ts and palette 2.0). */
export function surfaceTable(): Pick<KitSurfaceUniforms, 'uSurf' | 'uSurfAccent' | 'uSurfExtra'> {
  const surf: Vector4[] = [];
  const accent: Color[] = [];
  const extra: Vector4[] = [];
  for (let id = 0; id < SURFACE_LAYERS; id++) {
    const d = SURFACES[id];
    const mapping = !d ? 0 : d.mapping === 'roof' ? 1 : d.mapping === 'top' ? 2 : 0;
    surf.push(new Vector4(d ? 1 / d.scale : 1 / NOISE_SCALE, mapping, d?.strength ?? 0, d?.accent?.mix ?? 0));
    accent.push(new Color(d?.accent ? palette2[d.accent.token] : 0x000000));
    extra.push(new Vector4(SNOW_HINT[id] ?? 0.1, FOLIAGE.has(id) ? 1 : 0, 0, 0));
  }
  return { uSurf: { value: surf }, uSurfAccent: { value: accent }, uSurfExtra: { value: extra } };
}

/** Season tints for foliage surfaces and how much snow lies, per season. */
export const SEASON_LOOK: Record<Season, { tint: number; snow: number }> = {
  spring: { tint: 0xfdfff2, snow: 0 },
  summer: { tint: 0xf2f7e4, snow: 0 },
  autumn: { tint: 0xffe9b8, snow: 0 },
  winter: { tint: 0xe6e8e2, snow: 1 },
};

/** Fresh uniforms for a kit material outside the game (the gallery); the client binds its env's. */
export function kitSurfaceUniforms(patterns: DataArrayTexture): KitSurfaceUniforms {
  return {
    uPat: { value: patterns },
    ...surfaceTable(),
    uPatternK: { value: 1 },
    uFlowerK: { value: 1 },
    uMeadow: { value: new Color(palette2.meadow) },
    uSky: { value: new Color(0xd8e2e3) },
    uSkyTop: { value: new Color(0x8fb6d8) },
    uSunDir: { value: new Vector3(0.4, 0.8, 0.45).normalize() },
    uSunColor: { value: new Color(0xfff4e0) },
    uSnow: { value: 0 },
    uSnowColor: { value: new Color(palette.snow) },
    uSnowLie: { value: new Vector4(1, 0, 0.5, 0) },
    uSeasonTint: { value: new Color(SEASON_LOOK.spring.tint) },
    uSway: { value: 1 },
    uSwayTime: { value: 0 },
  };
}

/**
 * Sky fresnel and sun glint as GLSL, for glass and water (the kit material here, V1C's water
 * shader). `n` and `v` are world-space unit vectors (normal, and towards the camera).
 * - `qFresnel(n, v, power)`: 0 facing the camera, 1 at grazing angles.
 * - `qSkyFresnel(c, sky, n, v, base, k, power)`: mixes a color toward the sky by base + k * fresnel.
 * - `qSunGlint(n, v, sunDir, sunColor, shininess, k)`: a cheap Blinn highlight, to add to emissive.
 */
export const KIT_FRESNEL_GLSL = /* glsl */ `
float qFresnel(vec3 n, vec3 v, float power) {
  return pow(1.0 - clamp(dot(n, v), 0.0, 1.0), power);
}
vec3 qSkyFresnel(vec3 c, vec3 sky, vec3 n, vec3 v, float base, float k, float power) {
  return mix(c, sky, clamp(base + k * qFresnel(n, v, power), 0.0, 1.0));
}
vec3 qSunGlint(vec3 n, vec3 v, vec3 sunDir, vec3 sunColor, float shininess, float k) {
  vec3 h = normalize(sunDir + v);
  return sunColor * pow(max(dot(n, h), 0.0), shininess) * k;
}
`;

const KIT_VERTEX_HEAD = /* glsl */ `
attribute float surface;
varying vec3 vQWPos;
varying vec3 vQWNor;
varying float vQSurf;
#ifdef Q_RESIDENT_SNOW
varying float vQResSnow;
#endif
uniform float uSway;
uniform float uSwayTime;
uniform float uSnow;
#ifdef Q_PATTERN_LOCAL
varying vec3 vQPPos;
varying vec3 vQPNor;
#endif
`;

/**
 * A yard's packed earth (kits/props.ts, `groundPatch`) belongs to the ground, whose snow is painted by its
 * own hand, blue in the hollows. Under snow the yard sinks through the turf from its edges in, and what lies
 * there is the valley's: as a kit's face it was a pale slab ruled into the drifts.
 */
const KIT_SINK_VERTEX = /* glsl */ `
transformed.y -= step(abs(surface - ${SURFACE.dirt}.0), 0.5) * step(transformed.y, 0.012) * 0.03 * smoothstep(0.3, 0.85, uSnow);
`;

/** Sway: leaf and flower faces (hedges, planters, window boxes) breathe a little with height. */
const KIT_SWAY_VERTEX = /* glsl */ `
vQSurf = surface;
{
  float qLeafy =
    step(abs(surface - ${SURFACE.leaf}.0), 0.5) + step(abs(surface - ${SURFACE.flowers}.0), 0.5);
  float qH = max(transformed.y - 0.15, 0.0) * qLeafy * uSway;
  float qPh = transformed.x * 2.1 + transformed.z * 1.7;
  transformed.x += sin(uSwayTime * 1.3 + qPh) * qH * 0.02;
  transformed.z += cos(uSwayTime * 1.05 + qPh * 1.3) * qH * 0.015;
}
`;

const KIT_WORLD_VERTEX = /* glsl */ `
{
  vec4 qW = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  qW = instanceMatrix * qW;
#endif
#ifdef USE_BATCHING
  qW = batchingMatrix * qW;
#endif
  vQWPos = (modelMatrix * qW).xyz;
  vQWNor = inverseTransformDirection(transformedNormal, viewMatrix);
#ifdef Q_PATTERN_LOCAL
  vQPPos = transformed;
  vQPNor = objectNormal;
#endif
}
`;

/** How much of a pattern's relief (patterns.ts, `RELIEF`) the light finds: 1 is all of it. *(tune)* */
const RELIEF_SHOWS = 0.85;

const KIT_FRAGMENT_HEAD = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray uPat;
uniform vec4 uSurf[${SURFACE_LAYERS}];
uniform vec3 uSurfAccent[${SURFACE_LAYERS}];
uniform vec4 uSurfExtra[${SURFACE_LAYERS}];
uniform float uPatternK;
uniform float uYears;
uniform float uFlowerK;
uniform vec3 uMeadow;
uniform vec3 uSky;
uniform vec3 uSkyTop;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uSnow;
uniform vec3 uSnowColor;
uniform vec4 uSnowLie;
uniform vec3 uSeasonTint;
varying vec3 vQWPos;
varying vec3 vQWNor;
varying float vQSurf;
#ifdef Q_RESIDENT_SNOW
varying float vQResSnow;
#endif
// Where the pattern is laid from: world position, or (Q_PATTERN_LOCAL, moving pieces such as
// carts and folk) the vertex's own position before the instance matrix, so wood grain and cloth
// travel with the piece instead of sliding across it. Lighting, snow and the light map stay in
// world space.
#ifdef Q_PATTERN_LOCAL
varying vec3 vQPPos;
varying vec3 vQPNor;
#define Q_PPOS vQPPos
#else
#define Q_PPOS vQWPos
#endif
${KIT_FRESNEL_GLSL}
// Set by qKitSurface for the emissive glint: 1 on glass, 2 on water, else 0.
float qShiny = 0.0;
// How far the pattern's relief leans this pixel's normal (world): set by qKitSurface, added to the normal
// before the lights are summed (patterns.ts, RELIEF).
vec3 qLean = vec3(0.0);
// Set by qKitSurface on glass when rooms are on: the little room's color for the window's
// night glow to light (the client's glow multiplies by it); 1 is the flat glow.
vec3 qRoomTint = vec3(1.0);
#ifdef Q_ROOMS
vec3 qKitRoom(vec3 n, vec3 dx, vec3 dy);
#endif
${PANE_FRAGMENT_HEAD}
${PANE_FRAGMENT}

// What the years leave, for nothing out of doors is one color for long: damp climbs from the ground and greens
// what it stays in, rain draws streaks down a wall, the sun bleaches paint in patches and soot deepens
// others, old plaster cracks and lets go of its bricks, and lichen takes to a roof in rounds. years: 0 on what is new to 1
// on what is old; fine: how much of all this the eye is near enough to see. One read, all of it in the noise layer's
// four channels (patterns.ts), and the brick's where plaster has gone.
vec3 qPatina(vec3 o, int si, vec2 uv, vec2 gx, vec2 gy, float years, float fine) {
  float k = (0.35 + 0.65 * years) * uPatternK * fine;
  vec4 w = textureGrad(uPat, vec3(uv * 0.17 + 0.37 * float(si), ${NOISE_LAYER}.0), gx * 0.17, gy * 0.17);
  if (si == ${SURFACE.tile} || si == ${SURFACE.slate} || si == ${SURFACE.thatch} || si == ${SURFACE.zinc}) {
    // A roof: deeper and paler by whole patches, as it has been mended, and lichen where it is oldest.
    o *= mix(vec3(1.0), mix(vec3(0.8, 0.82, 0.88), vec3(1.16, 1.1, 1.0), smoothstep(0.36, 0.64, w.r)), 0.62 * k);
    float lichen = smoothstep(0.61, 0.69, w.r * 0.45 + w.b * 0.55) * k * fine;
    vec3 grown = si == ${SURFACE.tile} ? vec3(0.62, 0.47, 0.13) : si == ${SURFACE.thatch} ? vec3(0.2, 0.26, 0.08) : vec3(0.42, 0.45, 0.33);
    return mix(o, grown, lichen * 0.5);
  }
  o = mix(o, o * 1.1 + 0.035, smoothstep(0.53, 0.68, w.r) * 0.6 * k);
  o = mix(o, o * vec3(0.78, 0.77, 0.76), smoothstep(0.47, 0.33, w.r) * 0.65 * k);
  o *= 1.0 - 0.2 * smoothstep(0.56, 0.74, w.g) * k;
#ifdef Q_UP
  if (si == ${SURFACE.plaster}) {
    // A crack or two, each a stretch of one long line.
    float line = 1.0 - smoothstep(0.004, 0.016, abs(w.a - 0.5));
    o *= 1.0 - 0.34 * line * smoothstep(0.5, 0.6, w.b) * k;
    // Plaster comes away low down, in a shape with an edge, and the bricks under it are redder than any wall's.
    float off = w.r * 0.7 + w.g * 0.3 + 0.1 * (1.0 - smoothstep(0.1, 0.9, vQUp)) + 0.05 * years;
    if (off > 0.695 && years > 0.45) {
      float bs = uSurf[${SURFACE.brick}].x;
      vec4 b = textureGrad(uPat, vec3(uv * bs, ${SURFACE.brick}.0), gx * bs, gy * bs);
      vec3 brick = mix(vec3(0.46, 0.17, 0.1) * b.r * 2.0, vec3(0.5, 0.44, 0.36), b.g * 0.8);
      o = mix(o * (1.0 - 0.35 * smoothstep(0.695, 0.72, off)), brick * 0.86, smoothstep(0.72, 0.73, off));
    }
  }
  float damp = 1.0 - smoothstep(0.0, 0.1 + 0.42 * w.r, vQUp);
  o = mix(o, o * vec3(0.6, 0.66, 0.5) + vec3(0.004, 0.012, 0.0), damp * (0.5 + 0.35 * years) * uPatternK * fine);
#endif
  return o;
}

// The pattern laid on a face as the surface table says, the accent, meadow and flowers on grass,
// weathering from the noise layer, the season tint, then snow on upward faces. Branches only for
// plain faces (no pattern fetch), glass, water and flowers.
vec3 qKitSurface(vec3 c) {
  // (How old the face is rides over its surface's id, in steps of ${AGE_STEP}: weathering.ts.)
  int si = int(vQSurf + 0.5);
  float years = float(si / ${AGE_STEP}) * 0.5;
  si -= (si / ${AGE_STEP}) * ${AGE_STEP};
  bool plain = si < 1 || si == ${NOISE_LAYER} || si >= ${SURFACE_LAYERS};
  // Plain faces cost nothing over a flat color unless it snows. The id is the same on every vertex
  // of a face, so this branch never splits a 2 x 2 pixel quad and the derivatives below stay valid.
  if (plain && uSnow <= 0.0) return c;
  vec3 n = normalize(vQWNor);
#ifdef Q_PATTERN_LOCAL
  vec3 pn = normalize(vQPNor);
#else
  vec3 pn = n;
#endif
  // Gradients before the branches that follow: textureGrad keeps mipmaps right across face edges.
  vec3 dx = dFdx(Q_PPOS);
  vec3 dy = dFdy(Q_PPOS);
  const float nk = 1.0 / ${NOISE_SCALE}.0;
  vec2 nuv = Q_PPOS.xz * nk + vec2(Q_PPOS.y * 0.02);
  // New snow clings to steeper things than old snow does.
  float up = smoothstep(0.3 - 0.14 * uSnowLie.w, 0.75 - 0.17 * uSnowLie.w, n.y);
  // How much of what the years leave shows here (qPatina): from where a pixel is a twelfth of a tile a wall is all
  // one color again.
  float fine = 0.0;
#ifndef Q_PATTERN_LOCAL
  if ((si > 0 && si < 8) || si == ${SURFACE.zinc} || si == ${SURFACE.stucco})
    fine = uYears * (1.0 - smoothstep(0.045, 0.085, sqrt(max(dot(dx, dx), dot(dy, dy)))));
#endif
  // (Where all of that shows it has broad patches of its own, and these are not read.)
  float big = 0.5;
  if (fine < 1.0 || uSnow > 0.0) big = textureGrad(uPat, vec3(nuv, ${NOISE_LAYER}.0), dx.xz * nk, dy.xz * nk).r;
  float cover = up * clamp(uSnow * 1.3 - (1.0 - big) * 0.3, 0.0, 1.0);
  // The sides the noon sun reaches lose it in patches, and what is under it stands wet and dark.
  float thawed = 0.0;
  if (uSnow > 0.0) {
    float south = clamp(dot(n.xz, vec2(-0.42, 0.91)) * 1.7, 0.0, 1.0);
    thawed = smoothstep(0.34, 0.62, uSnowLie.y * south * 1.1 + (0.5 - big) * 0.9) * up * uSnow;
    cover *= 1.0 - thawed;
  }
#ifdef Q_RESIDENT_SNOW
  cover *= vQResSnow;
#endif
  // A beast is warm: a few flakes on its back and no more.
  if (si >= ${COAT.hide} && si <= ${WARM_SURFACE}) cover *= 0.14;
  if (plain) return mix(c, uSnowColor, cover);
  vec4 sp = uSurf[si];
  vec4 sx = uSurfExtra[si];
  bool top = sp.y > 1.5 || abs(pn.y) > (sp.y > 0.5 ? 0.97 : 0.9);
  vec2 uv;
  vec2 gx;
  vec2 gy;
  // The ways u and v run on the face.
  vec3 along = vec3(1.0, 0.0, 0.0);
  vec3 rise = vec3(0.0, 0.0, 1.0);
  if (top) {
    uv = Q_PPOS.xz; gx = dx.xz; gy = dy.xz;
  } else {
    float hl = length(pn.xz);
    vec2 t = hl > 1e-3 ? vec2(-pn.z, pn.x) / hl : vec2(1.0, 0.0);
    along = vec3(t.x, 0.0, t.y);
    rise = vec3(t.y * -pn.y, hl, t.x * pn.y);
    // Roof courses: v runs along the slope, so a steep and a shallow roof get the same courses.
    float vk = sp.y > 0.5 ? 1.0 / max(hl, 0.35) : 1.0;
    uv = vec2(dot(Q_PPOS.xz, t), Q_PPOS.y * vk);
    gx = vec2(dot(dx.xz, t), dx.y * vk);
    gy = vec2(dot(dy.xz, t), dy.y * vk);
  }
#ifdef Q_RESIDENT_SNOW
  // On folk the weave is that of clothes, and faint: at the kit's scale a thread of it was as wide as a hand, and at the
  // kit's strength it was a grid ruled on an apron.
  if (si == ${SURFACE.cloth}) { uv *= 11.0; gx *= 11.0; gy *= 11.0; sp.z *= 0.4; }
#endif
  vec4 p = textureGrad(uPat, vec3(uv * sp.x, float(si)), gx * sp.x, gy * sp.x);
  vec3 o;
  if (si == ${SURFACE.flowers}) {
    o = mix(c, p.rgb, p.a);
  } else if (si == ${SURFACE.glass} || si == ${SURFACE.water}) {
    vec3 v = normalize(cameraPosition - vQWPos);
    vec3 sky = mix(uSky, uSkyTop, 0.35);
    bool water = si == ${SURFACE.water};
    o = qSkyFresnel(c, sky, n, v, water ? 0.22 : 0.16, water ? 0.5 : 0.45, water ? 3.0 : 2.0);
    qShiny = water ? 2.0 : 1.0;
    if (!water && vQPane.z > 0.0) o = qPane(c, n, v, dx, dy);
#ifdef Q_ROOMS
    else if (!water) qRoomTint = qKitRoom(n, dx, dy);
#endif
  } else {
    o = c * mix(1.0, p.r * 2.0, sp.z * uPatternK);
    o = mix(o, uSurfAccent[si], p.g * sp.w * (si == ${SURFACE.awning} ? 1.0 : uPatternK));
    float grass = si == ${SURFACE.grass} ? 1.0 : 0.0;
    o = mix(o, uMeadow, smoothstep(0.42, 0.72, big) * 0.5 * uPatternK * grass);
    vec3 fc = p.b > 0.5 ? vec3(0.92, 0.86, 0.9) : vec3(0.95, 0.78, 0.3);
    o = mix(o, fc, p.g * 0.85 * uFlowerK * grass);
    // Weathering: broad, soft patches of light and shade on walls, roofs and ground.
    o *= mix(1.0, 0.9 + 0.2 * big, uPatternK * 0.8 * sp.z * (1.0 - fine));
    if (fine > 0.0) o = qPatina(o, si, uv, gx, gy, years, fine);
    o *= mix(vec3(1.0), uSeasonTint, sx.y);
#ifndef Q_PATTERN_LOCAL
    // (Grass keeps a flower's hue where the others keep their relief.)
    vec2 slope = (p.ba * 255.0 - ${RELIEF.level}.0) / ${RELIEF.unit}.0;
    qLean = (along * slope.x + rise * slope.y) * (-${RELIEF_SHOWS.toFixed(2)} * uPatternK * (1.0 - grass) * (1.0 - cover));
#endif
  }
  // Snow covers the pattern gradually: a dusting lies along the courses of thatch, slate and tile and the
  // roof looks through it; a week of it keeps no more than a hint of them.
  float thin = 1.0 - smoothstep(0.0, 0.6, uSnowLie.x);
  vec3 snow = uSnowColor * (1.0 + (p.r * 2.0 - 1.0) * sx.x * (1.0 + thin)) * (0.97 + 0.05 * big);
  cover *= mix(1.0, smoothstep(0.24, 0.66, p.r * 0.75 + big * 0.35), thin * 0.85);
  return mix(o * (1.0 - 0.3 * thawed), snow, cover);
}

// The glint on glass and water, for the emissive term (none on a lit window pane).
vec3 qKitGlint(float lit) {
  if (qShiny < 0.5) return vec3(0.0);
  vec3 n = normalize(vQWNor);
  vec3 v = normalize(cameraPosition - vQWPos);
  bool water = qShiny > 1.5;
  return qSunGlint(n, v, uSunDir, uSunColor, water ? 120.0 : 60.0, water ? 0.9 : 0.35) * (1.0 - lit);
}
`;

/**
 * What a kit or resident material needs to read the client's light map (the art package draws
 * none of its own): GLSL declaring the reader's uniforms and `vec3 qLamp(vec2 xz, float up)` (the
 * client's `LIGHT_MAP_GLSL`), those uniforms, and the night (0 by day, 1 at full night).
 */
export interface KitLampOptions {
  glsl: string;
  uniforms: Record<string, { value: unknown }>;
  night: { value: number };
}

/**
 * How strongly kit faces take the lamplight (an emissive on the face's own color). 0.65, was
 * 0.8, after the owner's first night on the laptop found buildings a little bright.
 */
const KIT_LAMP_GAIN = '0.8';

/**
 * Walls, decor, carts and animals read the light map a little in front of the face along its
 * normal (a wall facing the lamp samples nearer it than one facing away, which gives the pool a
 * direction for free), fading out between 1.5 and 4 tiles up (`qLamp`'s curve, by the kit's own
 * height), as an emissive on the face's color, by night squared. A breath of light, not a wash:
 * a wall takes most of it low down, less toward its eaves (lamps hang about a tile up), and roofs
 * and other upward faces above a tile take little (the pools below them are not under the sky).
 */
const KIT_LAMP_FRAGMENT = /* glsl */ `
uniform float uLampNight;
vec3 qKitLamp(vec3 albedo) {
  if (uLampNight < 0.01) return vec3(0.0);
  vec3 n = normalize(vQWNor);
  vec2 xz = vQWPos.xz + n.xz * 0.45;
  float k = 1.0 - 0.45 * smoothstep(0.3, 1.4, vQUp);
  k *= 1.0 - 0.95 * smoothstep(0.3, 0.7, n.y) * smoothstep(0.6, 1.1, vQUp);
  return albedo * qLamp(xz, vQUp) * (k * uLampNight * uLampNight * ${KIT_LAMP_GAIN});
}
`;

/**
 * The room a lit pane looks into (rooms.ts), by parallax. The facade is cut into room cells,
 * a tile wide and a storey tall (0.72 tiles from 0.14 up, which keeps the kits' window rows inside
 * one storey), measured from the building's origin, and each cell is a box 0.42 tiles deep. The
 * view ray through the pane meets the box's back wall, a side wall, the floor or the ceiling, and
 * that face is read from the room's layer with one fetch (the layer holds all five; rooms.ts). The
 * room and whether someone is home come from the building's origin and the cell (`qRoomPick`, the
 * twin of rooms.ts `roomFor`). Returns the room's color, lit warm, for the window's glow to take;
 * 1 (the flat glow) with rooms off (`uRooms`, off on Low) or on a pane that is not upright.
 */
const KIT_ROOM_FRAGMENT = /* glsl */ `
uniform float uRooms;
varying vec3 vQOrigin;
vec2 qRoomPick(vec2 o, vec2 cell) {
  // (A little past the whole tile an origin stands on: interpolated across a pane, 6 is as often 5.9999.)
  vec2 io = floor(o + 0.25);
  float v = io.x * 73.0 + io.y * 151.0 + cell.x * 37.0 + cell.y * 91.0 + io.x * io.y * 7.0;
  float m = v - 40.0 * floor((v + 0.5) / 40.0);
  float k = floor((m + 0.5) / ${ROOM_LAYERS}.0);
  return vec2(m - ${ROOM_LAYERS}.0 * k, k < 1.5 ? 1.0 : 0.0);
}
vec3 qKitRoom(vec3 n, vec3 dx, vec3 dy) {
  float hl = length(n.xz);
  if (uRooms < 0.5 || hl < 0.7) return vec3(1.0);
  vec2 t = vec2(-n.z, n.x) / hl;
  vec3 v = normalize(cameraPosition - vQWPos);
  const vec3 CELL = vec3(1.0, 0.72, 0.42);
  float u = dot(vQWPos.xz - vQOrigin.xz, t) / CELL.x;
  float w = (vQUp - 0.14) / CELL.y;
  vec2 cell = floor(vec2(u, w));
  vec3 p = vec3(u - cell.x, w - cell.y, 0.0);
  vec3 rd = vec3(-dot(v.xz, t) / CELL.x, -v.y / CELL.y, max(dot(v, n), 0.05) / CELL.z);
  rd.x = abs(rd.x) < 1e-4 ? 1e-4 : rd.x;
  rd.y = abs(rd.y) < 1e-4 ? 1e-4 : rd.y;
  vec3 tt = (step(vec3(0.0), rd) - p) / rd;
  float tm = min(min(tt.x, tt.y), tt.z);
  vec3 h = p + rd * tm;
  vec2 uv;
  float lit;
  float back = 0.0;
  if (tm >= tt.z) {
    uv = vec2(0.06 + 0.88 * h.x, 0.1 + 0.8 * h.y);
    lit = 1.0;
    back = 1.0;
  } else if (tm >= tt.y) {
    uv = vec2(0.06 + 0.88 * h.x, rd.y < 0.0 ? 0.012 + 0.076 * h.z : 0.912 + 0.076 * h.z);
    lit = rd.y < 0.0 ? 0.85 : 0.62;
  } else {
    uv = vec2(rd.x < 0.0 ? 0.008 + 0.044 * h.z : 0.992 - 0.044 * h.z, 0.1 + 0.8 * h.y);
    lit = 0.78;
  }
  // The room's lamp stands near the window: a little dimmer toward the back.
  lit *= 1.08 - 0.22 * h.z;
  vec2 pick = qRoomPick(vQOrigin.xz, cell);
  float lod = log2(max(max(length(dx), length(dy)) * 240.0, 1.0));
  vec4 r = textureLod(uPat, vec3(uv, ${ROOM_LAYER}.0 + pick.x), lod);
  vec3 c = r.rgb * r.rgb;
  c = mix(c, vec3(0.06, 0.04, 0.03), r.a * pick.y * back);
  vec3 room = c * (lit * 1.15);
  // Far off a pane is a few pixels: it keeps the full glow with a hint of its room's color (livelier
  // windows from the default camera), and the room shows as the camera comes in.
  float far = smoothstep(2.6, 4.6, lod);
  vec3 hue = room / max(dot(room, vec3(0.3, 0.55, 0.15)), 0.05);
  return mix(room, mix(vec3(1.0), hue, 0.3), far);
}
`;

/** The vertex side of the rooms: the building's origin, and the height above its foot. */
const KIT_ROOM_VERTEX = /* glsl */ `
{
  vec4 qO = vec4(0.0, 0.0, 0.0, 1.0);
#ifdef USE_INSTANCING
  qO = instanceMatrix * qO;
#endif
#ifdef USE_BATCHING
  qO = batchingMatrix * qO;
#endif
  vQOrigin = (modelMatrix * qO).xyz;
}
`;

/**
 * Patches a Lambert material's shaders into the lean kit material: call it first inside
 * `onBeforeCompile`, then add any further replacements (the client's night glow). The fragment
 * shader's emissive step adds the glint through `qKitGlint(lit)`; the caller adds it after its own
 * emissive (see the client's render/material.ts), passing how lit the face is (0 to 1).
 * With `lamp`, faces also take the light map's lamplight (`KitLampOptions`); with `rooms` (1 on,
 * 0 off), lit panes show a little room (`qRoomTint`, which the caller's window glow multiplies).
 */
export function patchKitShader(
  shader: WebGLProgramParametersWithUniforms,
  u: KitSurfaceUniforms,
  lamp?: KitLampOptions,
  rooms?: { value: number },
): void {
  Object.assign(shader.uniforms, u);
  shader.uniforms.uSnowLie ??= { value: new Vector4(1, 0, 0.5, 0) };
  shader.uniforms.uYears ??= { value: 1 };
  if (lamp) Object.assign(shader.uniforms, lamp.uniforms, { uLampNight: lamp.night });
  if (rooms) shader.uniforms.uRooms = rooms;
  // Window glass (panes.ts): how dark it is out, for lit curtains, and the clock whoever passes walks by.
  shader.uniforms.uPaneNight = u.uPaneNight ?? { value: 0 };
  shader.uniforms.uPaneTime = u.uSwayTime;
  const up = lamp !== undefined || rooms !== undefined;
  const vertexHead = [
    KIT_VERTEX_HEAD,
    PANE_VERTEX_HEAD,
    up ? 'varying float vQUp;' : '',
    rooms ? 'varying vec3 vQOrigin;' : '',
  ].join('\n');
  const world = [KIT_WORLD_VERTEX, up ? 'vQUp = transformed.y;' : '', rooms ? KIT_ROOM_VERTEX : ''].join(
    '\n',
  );
  const fragmentHead = [
    rooms ? '#define Q_ROOMS' : '',
    up ? '#define Q_UP\nvarying float vQUp;' : '',
    KIT_FRAGMENT_HEAD,
    rooms ? KIT_ROOM_FRAGMENT : '',
    lamp ? `${lamp.glsl}\n${KIT_LAMP_FRAGMENT}` : '',
  ].join('\n');
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${vertexHead}`)
    .replace('#include <color_vertex>', `#include <color_vertex>\n${PANE_VERTEX}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n${KIT_SWAY_VERTEX}\n${KIT_SINK_VERTEX}`)
    .replace('#include <project_vertex>', `#include <project_vertex>\n${world}`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${fragmentHead}`)
    .replace(
      '#include <color_fragment>',
      '#include <color_fragment>\ndiffuseColor.rgb = qKitSurface(diffuseColor.rgb);',
    )
    .replace(
      '#include <normal_fragment_maps>',
      '#include <normal_fragment_maps>\nnormal = normalize(normal + mat3(viewMatrix) * qLean);',
    );
  if (lamp)
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\ntotalEmissiveRadiance += qKitLamp(diffuseColor.rgb);',
    );
}

/** A Lambert kit material with vertex colors, patched by `patchKitShader` (the gallery's). */
export function createLeanKitMaterial(u: KitSurfaceUniforms): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (shader) => {
    patchKitShader(shader, u);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\ntotalEmissiveRadiance += qKitGlint(0.0);',
    );
  };
  m.customProgramCacheKey = () => 'qoti-lean-kit';
  m.userData.kitHooks = { season: 'spring', snow: 0, sway: 1 } satisfies KitMaterialHooks;
  m.userData.kitUniforms = u;
  return m;
}
