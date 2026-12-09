export { mixHex, seeded, ShapeBuilder, vary, type V3 } from './geometry';
export {
  decodeHomeGlow,
  GLOW_DIAL,
  GLOW_SHUTTER_OPEN,
  GLOW_SHUTTER_SEAM,
  GLOW_SHUTTER_SHUT,
  GLOW_WASHING,
  seamGlow,
  shutterGlow,
  spotHash,
  washingGlow,
  WASHING_LINE_MAX,
} from './homeCodes';
export { GRIME, GRIME_HEIGHT, MOSS, weatherAmounts, weatherGeometry } from './weathering';
export { brushDabs, type DabBlob, type DabOptions } from './dabs';
export { CARD_SURFACE, cardOfSurface, cardSurface, LEAF_MASK_GLSL, leafMaskAtlas } from './leafCard';
export {
  ANCHOR_NAMES,
  anchorsFor,
  BODY_INSET,
  clearAnchorCache,
  deriveAnchors,
  plotBody,
  type AnchorName,
  type AnchorOptions,
  type DerivedAnchors,
  type GroundBox,
} from './anchors';
export {
  boundsOf,
  CLEAR_BAND,
  CLEAR_CELLS,
  clearanceOf,
  cloneClearance,
  doorCorridor,
  DOOR_HALF,
  dressingCount,
  EAVES_MIN_RUN,
  eavesLineOf,
  fitPlacement,
  footprintOf,
  FRONT_OVERHANG,
  markPlacement,
  placementFree,
  matches,
  mix32,
  paramsFor,
  resolveDressing,
  rulesFor,
  solidAt,
  subjectKey,
  validateDressingRules,
  type Clearance,
  type DressingSubject,
  type EavesLine,
  type PieceBounds,
  type Placement,
} from './dressing';
export {
  facadeOf,
  FACADE_CELLS_X,
  FACADE_CELLS_Y,
  FACADE_PROUD,
  FACADE_SUB,
  FACADE_TOUCH,
  facadeSignSpots,
  SIGN_SIZE,
  signWall,
  WALL_BEHIND_DOOR,
  WINDOW_CLEAR,
  type Facade,
  type FacadeSpot,
} from './facade';
export {
  artKitId,
  kitById,
  kits,
  WALL_KITS,
  type Kit,
  type KitAnchors,
  type KitBuildOptions,
  type KitPart,
} from './kits';
export { MASTER_EMBLEMS } from './kits/masterSign';
export { EAVES_KINDS, EAVES_TOP, eavesHooks, type EavesKind } from './kits/homes';
export { plaqueGeometry, ROSETTE_COLORS, rosetteGeometry } from './kits/show';
export type { AnchorPoint, AnchorRect, AnchorRun } from './kits/types';
export type { AnimalKind } from './kits/types';
export {
  animalArt,
  DOG_VARIANTS,
  dogArt,
  standingAnimal,
  standingDog,
  type AnimalLevel,
  wolfGeometry,
  type AnimalArt,
  type DogArt,
} from './kits/animals';
export { ICICLE_GLOW, ICICLE_MAX, ICICLE_RANKS } from './kits/roofs';
export {
  clockHandArt,
  flierArt,
  KITE_COLORS,
  kiteArt,
  NEST_HEIGHT,
  NEST_RADIUS,
  storkArt,
  storkNest,
  vaneArt,
  vanePost,
  type FlierArt,
  type FlierKind,
  type StorkArt,
} from './kits/birds';
export { WILD_KINDS, wildArt, type WildArt, type WildKind } from './kits/wildlife';
export {
  BED_Y,
  CARTER_SEAT,
  cartBodyGeometry,
  cartLoadGeometry,
  cartWheelGeometry,
  mergeFlat,
  PONY_OFFSET,
  WHEEL_RADIUS,
  WHEEL_X,
} from './kits/vehicles';
export {
  DISTRICT_STYLES,
  districtLook,
  districtStyle,
  type DistrictLook,
  type DistrictStyle,
  type GardenEdge,
} from './kits/district';
export { orchardTree, seasonOf } from './kits/village';
export { backGarden } from './kits/gardens';
export { businessParams, type BusinessLevel } from './kits/business';
export {
  CLOTH_COLORS,
  EXTRA_KINDS,
  extraGeometry,
  HAND_R,
  HAT_KINDS,
  isSpecies,
  POLE_CARRY,
  POLE_GRIP,
  POLE_LIFT,
  POLE_REACH,
  POLE_TIP,
  PROP_KINDS,
  propGeometry,
  residentGeometry,
  ROPE_SPAN,
  residentLook,
  SPECIES_ART,
  SPECIES_IDS,
  storyOutfit,
  workMotion,
  type ExtraKind,
  type HatKind,
  type PropKind,
  type ResidentDetail,
  type ResidentLook,
  type ResidentLookInput,
  type SpeciesId,
  type WorkMotion,
} from './kits/residents';
export { LANTERN_LIGHT } from './kits/instruments';
export { stookGeometry, stubbleTileGeometry, WHEAT_ROWS, wheatTileGeometry } from './kits/fields';
export { constructionGeometry, upgradeScaffold, type ConstructionOptions } from './kits/construction';
export { beaconFlameGeometry, projectPennantGeometry } from './kits/projects';
export { ACCENT_SWATCHES, ROOF_MATERIALS, ROOF_SWATCHES, WALL_SWATCHES } from './kits/style';
export {
  clampStoreys,
  isRowKit,
  MAX_ROW_STOREYS,
  ROW_EAVES,
  ROW_NATIVE_STOREYS,
  rowEaves,
  storeyLift,
  storeyWall,
} from './kits/rows';
export { BUNDLE_GOODS, bundleGeometry, crateOf, GOOD_COLORS, pileLevel, pileOf } from './kits/goods';
export {
  ELBOW_Y,
  JOINTS,
  KNEE_Y,
  PAINT,
  RIG,
  RIG_PIVOTS,
  RigBuilder,
  jointRing,
  type Channel,
  type Joint,
} from './rig';
export { beam, cylX, cylZ, panel } from './shapes';
export {
  bindResidentMaterial,
  createEmissiveKitMaterial,
  createGhostMaterial,
  createKitMaterial,
  createLeanKitMaterial,
  createResidentMaterial,
  FUR_ATTRIBUTE,
  GAIT_ATTRIBUTE,
  GAIT_NONE,
  GAIT_SIZE,
  KIT_FRESNEL_GLSL,
  KIT_PATTERN_LOCAL,
  kitSurfaceUniforms,
  HOLD_UP,
  MOTION,
  packFur,
  patchKitShader,
  SEASON_LOOK,
  setKitMaterialHooks,
  surfaceTable,
  usePatternLocal,
  writeGait,
  type Gait,
  type KitLampOptions,
  type KitMaterialHooks,
  type KitSurfaceUniforms,
  type Season,
  residentSnowFactor,
} from './materials';
export {
  ACCENTS,
  LAMP_COLORS,
  palette,
  palette2,
  PLASTERS,
  ROOFS,
  SEAT_COLORS,
  storybookInk,
  TERRAIN_COLORS,
  type Palette2Single,
} from './palette';
export {
  createPatternArray,
  generatePatterns,
  lastPatternMs,
  PATTERN_CHANNELS,
  PATTERN_ONE,
  PATTERN_SIZE,
  type PatternFill,
} from './patterns';
export {
  NOISE_LAYER,
  NOISE_SCALE,
  PATTERN_LAYERS,
  ROOM_LAYER,
  ROOM_LAYERS,
  SURFACE,
  SURFACE_LAYERS,
  surfaceDef,
  SURFACES,
  type SurfaceDef,
  type SurfaceId,
  type SurfaceMapping,
  type SurfaceName,
} from './surface';
export {
  BAND_STAGE,
  BONFIRE_FLAME,
  bandProps,
  bandStage,
  circusGeometry,
  FESTIVAL_COLORS,
  festoonPosts,
  garlandRun,
  lanternPole,
  maypole,
  pumpkin,
  sheaf,
  STALL_COUNTER,
  stoneRing,
} from './kits/festival';
export {
  babyBunting,
  cradle,
  doorstepBaby,
  footprints,
  lanternPost,
  momentLanterns,
  MOMENT_LANTERNS,
  petals,
  pram,
  snowman,
  SUPPER_TABLE,
  supperTable,
  weddingArch,
} from './kits/moments';
export { gatheringPieces, TEA_TABLE, type GatheringPiece } from './kits/gatherings';
export { fitModules, moduleAnchors } from './kits/modules';
export {
  BRAZIER_FIRE,
  clothOf,
  FADE,
  faded,
  LAMP_LIT_GLOW,
  LAMP_LIT_GROW,
  lampFlameGeometry,
  restOf,
  type FlameBox,
  type PieceRest,
} from './kits/lamplight';
