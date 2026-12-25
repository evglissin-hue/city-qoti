// Render layer registry: one line per layer, in alphabetical order. Draw order comes from
// materials and renderOrder, not from this list.
import { agentsLayer } from './agents';
import { animalsLayer } from './animals';
import { bandstandLayer } from './bandstand';
import { birdsLayer } from './birds';
import { blobsLayer } from './blobs';
import { buildingsLayer } from './buildings';
import { cartsLayer } from './carts';
import { countrysideLayer } from './countryside';
import { crittersLayer } from './critters';
import { customsLayer } from './customs';
import { decorLayer } from './decor';
import { dressingLayer } from './dressing';
import { duetMarksLayer } from './duetMarks';
import { duetsLayer } from './duets';
import { effectsLayer } from './effects';
import { endpaperLayer } from './endpaper';
import { festivalLayer } from './festival';
import { festivalFxLayer } from './festivalFx';
import { fieldsLayer } from './fields';
import { floraLayer } from './flora';
import { floodLayer } from './flood';
import { gatheringsLayer } from './gatherings';
import { ghostsLayer } from './ghosts';
import { hensLayer } from './hens';
import { horizonLayer } from './horizon';
import { keepsakesLayer } from './keepsakes';
import { lampShadesLayer } from './lampShades';
import { lightsLayer } from './lights';
import { meadowLayer } from './meadow';
import { momentPetalsLayer } from './momentPetals';
import { momentsLayer } from './moments';
import { musiciansLayer } from './musicians';
import { natureLayer } from './nature';
import { nearGroundLayer } from './nearGround';
import { notesLayer } from './notes';
import { overlaysLayer } from './overlays';
import { petsLayer } from './pets';
import { plantedLayer } from './planted';
import { presenceLayer } from './presence';
import { proclamationLayer } from './proclamation';
import { projectsLayer } from './projects';
import { riddleLayer } from './riddle';
import { roadsLayer } from './roads';
import { scoutPrintsLayer } from './scoutPrints';
import { showLayer } from './show';
import { signsLayer } from './signs';
import { skyLayer } from './sky';
import { streetLayer } from './street';
import { strollersLayer } from './strollers';
import { telegraphLayer } from './telegraph';
import { terrainLayer } from './terrain';
import { treesLayer } from './trees';
import type { LayerFactory } from './types';
import { watchmanLayer } from './watchman';
import { waterLayer } from './water';
import { watersideLayer } from './waterside';
import { wayRibbonLayer } from './wayRibbon';
import { weatherLayer } from './weather';
import { wildlifeLayer } from './wildlife';
import { wildsAfloatLayer, wildsLayer } from './wilds';
import { wildsNightLayer } from './wildsNight';
import { windToysLayer } from './windToys';
import { woodlandLayer } from './woodland';

// prettier-ignore
export const layerFactories: readonly LayerFactory[] = [
  agentsLayer,
  animalsLayer,
  bandstandLayer,
  birdsLayer,
  blobsLayer,
  buildingsLayer,
  cartsLayer,
  countrysideLayer,
  crittersLayer,
  customsLayer,
  decorLayer,
  dressingLayer,
  duetMarksLayer,
  duetsLayer,
  effectsLayer,
  endpaperLayer,
  festivalLayer,
  festivalFxLayer,
  fieldsLayer,
  floodLayer,
  floraLayer,
  gatheringsLayer,
  ghostsLayer,
  hensLayer,
  horizonLayer,
  keepsakesLayer,
  lampShadesLayer,
  lightsLayer,
  meadowLayer,
  momentPetalsLayer,
  momentsLayer,
  musiciansLayer,
  natureLayer,
  nearGroundLayer,
  notesLayer,
  overlaysLayer,
  petsLayer,
  plantedLayer,
  presenceLayer,
  proclamationLayer,
  projectsLayer,
  riddleLayer,
  roadsLayer,
  scoutPrintsLayer,
  showLayer,
  signsLayer,
  skyLayer,
  streetLayer,
  strollersLayer,
  telegraphLayer,
  terrainLayer,
  treesLayer,
  watchmanLayer,
  waterLayer,
  watersideLayer,
  wayRibbonLayer,
  weatherLayer,
  wildlifeLayer,
  wildsLayer,
  wildsAfloatLayer,
  wildsNightLayer,
  windToysLayer,
  woodlandLayer,
];

export type { AgentsLayer } from './agents';
export type { AnimalsLayer } from './animals';
export type { BuildingsLayer } from './buildings';
export type { CartsLayer } from './carts';
export type { CustomsLayer } from './customs';
export type { DressingLayer } from './dressing';
export type { EffectsLayer } from './effects';
export type { FestivalFxLayer } from './festivalFx';
export type { GhostLayer } from './ghosts';
export type { HighlightArea, OverlaysLayer } from './overlays';
export type { PetsLayer } from './pets';
export type { PresenceLayer } from './presence';
export type { StrollersLayer } from './strollers';
export type { LayerContext, LayerFactory, RenderLayer } from './types';
