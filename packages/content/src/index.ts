// Content registry. Add one line per entry, kept in alphabetical order, so parallel
// branches adding different entries merge cleanly. The one exception is `goods`: its order is
// append-only, because a good's position is its index in every per-good array in saved state
// (R1.0 started it afresh with the sixteen goods of docs/spec/13-ledger.md).
import * as A from './achievements';
import { AGREEMENTS } from './agreements';
import * as Ba from './baskets';
import * as Bk from './beekeeper';
import * as B from './buildings';
import * as Cl from './callings';
import * as Cp from './captain';
import * as Ca from './carts';
import * as Ch from './charters';
import * as Ck from './clockmaker';
import * as C from './chronicle';
import * as CD from './cozyDecor';
import * as D from './decor';
import * as Di from './districts';
import * as Dr from './dressing';
import * as DrR from './dressingRules';
import * as Du from './duets';
import { ERA, eraBegan } from './era';
import * as Co from './commissions';
import * as CT from './customTwists';
import * as EB from './eveningBuildings';
import * as Fe from './festivals';
import * as FC from './festivalsChronicle';
import * as FD from './fineDecor';
import * as G from './goods';
import * as Gp from './gaps';
import * as Ga from './gatherings';
import { foundingWishes } from './firstAsks';
import * as Gu from './guide';
import * as He from './herbalist';
import * as I from './innovations';
import * as Le from './leans';
import * as L from './lives';
import * as Ma from './masters';
import * as MF from './memoriesOfFolk';
import * as Mk from './marks';
import * as MD from './masterDecor';
import { familyNames } from './names';
import * as N from './neighbors';
import * as Na from './nature';
import * as ND from './natureDecor';
import * as OT from './oldTown';
import * as P from './patterns';
import * as Pj from './projects';
import * as Pe from './petitions';
import { PLACES } from './places';
import * as Ri from './riddles';
import * as R from './roads';
import * as SA from './seasonsAchievements';
import * as SB from './seasonsBuildings';
import * as SC from './seasonsChronicle';
import * as SP from './seasonsPatterns';
import * as Se from './seasons';
import * as Sr from './stories';
import * as Sp from './species';
import * as St from './styles';
import { STEAM } from './steam';
import * as SBd from './steamBuildings';
import * as Sm from './stonemason';
import * as Sh from './show';
import * as Si from './signatureDecor';
import { SUPPLIES } from './supplies';
import * as Sw from './swatches';
import * as TA from './townAchievements';
import * as TB from './townBook';
import * as TBd from './townBuildings';
import * as TDe from './townDecor';
import * as TP from './townPatterns';
import { TOURISM } from './tourism';
import * as T from './trees';
import * as Th from './threats';
import * as Tr from './traits';
import * as Td from './trades';
import * as TD from './tradeDecor';
import * as UC from './undertakingsChronicle';
import * as VB from './villageBuildings';
import * as VD from './villageDecor';
import * as VP from './villagePatterns';
import * as Wi from './wilds';
import * as W from './wishes';
import * as Z from './zones';
import type {
  AchievementDef,
  BuildingDef,
  CallingDef,
  CartDef,
  CharterDef,
  CommissionDef,
  ChronicleTemplate,
  Content,
  CustomDef,
  DecorDef,
  DistrictPolicyDef,
  DistrictStyleDef,
  EventDef,
  FestivalDef,
  FestivalTwistDef,
  GapDef,
  GoodDef,
  InnovationDef,
  LeanDef,
  MasterDef,
  ModuleDef,
  NeedsBasket,
  NeighborDef,
  PatternDef,
  ProjectDef,
  RenownDef,
  RoadDef,
  SeasonDef,
  ShowDef,
  SpeciesDef,
  SpecialtyDef,
  StoryArc,
  SwatchDef,
  ThreatDef,
  TradeDef,
  TraitDef,
  TreeDef,
  WeatherDef,
  WildlifeDef,
  WishTemplate,
  ZoneDef,
} from './types';

export { callingPhrases } from './callings';
export { chroniclePhrases } from './chronicle';
export { MASTERY, masterWords } from './masters';
export { markPhrases, markWords, type MarkWords } from './marks';
export { festivalTuning } from './festivals';
export { floodShelter } from './nature';
export {
  EFFECTS,
  PERCENT_EFFECTS,
  POINT_EFFECTS,
  type EffectWhere,
  type TownEffect,
  type TownEffectKey,
} from './effects';
export { effectIsGift, effectLine, type EffectWhen } from './effectWords';
export {
  bellCounts,
  BELLS,
  bellsSays,
  bellTunes,
  BRIDGE,
  bridgeSays,
  duetById,
  duetMemories,
  duets,
  DUETS,
  duetWords,
  FRAME,
  FRAME_RAISING,
  frameCalls,
  frameSays,
  LAMPS,
  lampsSays,
  OAK,
  oakSays,
  type DuetCall,
  type DuetDef,
} from './duets';
export {
  SIGHT_KINDS,
  sightById,
  sights,
  WALK,
  walkLetter,
  walkMemory,
  walkPage,
  walkWords,
  type SightDef,
  type SightKind,
  type SightWords,
} from './sights';
export { askWords, cardLetter, clearTable, pieceWords, TABLE, type AskWords } from './table';
export {
  MONTHS,
  SPRING,
  WILD_PARTS,
  WILD_POWERS,
  wildCalled,
  wildDeedById,
  wildDeeds,
  wildEffects,
  wildLetter,
  wildMoods,
  wildNothing,
  wildReasonNames,
  WILDS,
  wildTurnById,
  wildTurns,
  type WildDeedDef,
  type WildMood,
  type WildPowerId,
  type WildTurnDef,
} from './wilds';
export { GATHERING, gatheringById, gatherings, type GatheringDef, type GatheringTuning } from './gatherings';
export { KEEPSAKES, memoryKindById, memoryKinds, memoryWords, tellingOf, temperOf } from './keepsakes';
export type { KeepsakeShape, MemoryKindDef } from './keepsakeTypes';
export { memorableWishes, type MemorableWish } from './memoriesOfFolk';
export {
  BETWEEN,
  customById,
  MEETING,
  meetingMemory,
  meetingWords,
  petitionById,
  petitions,
  TEMPERS,
  type BetweenId,
} from './petitions';
export { PETITION_WORDS, READINGS, SPOT_WORDS, type ReadingId } from './petitionReadings';
export type {
  Bringer,
  CustomEffect,
  MeetingTuning,
  PetitionDef,
  PetitionFact,
  PetitionNeed,
  PetitionSide,
  Sayings,
  Temper,
} from './petitionTypes';
export { PLACES } from './places';
export { placeWords } from './placeWords';
export { showBar, showDefend, showNotes, showWords } from './show';
export { STREET_NAMES } from './streetNames';
export { scoutWords } from './threats';
export { SUPPLIES } from './supplies';
export { TOWN_BOOK, townBookPhrases } from './townBook';
export { TRADE_PIECE_GOODS } from './trades';
export { lifePhrases } from './lives';
export { familyNames, valleyNamePrefixes, valleyNameSuffixes } from './names';
export { villagePhrases } from './villageText';
export { charterPosted } from './charters';
export { raidTrial } from './seasonsChronicle';
export {
  HAND,
  laws,
  suitById,
  suits,
  undertakingById,
  undertakings,
  type Law,
  type Leaving,
  type SeasonTerm,
  type Suit,
  type SuitDef,
  type UndertakingDef,
} from './undertakings';
export { handMemories, handWords } from './undertakingsChronicle';
export { reasonOf, RIDDLE, riddleById, riddleMemory, riddles, riddleWords } from './riddles';
export { POSY_WORDS, riddleClueById, riddleClues, SCARF_WORDS, TRAIT_TRACES } from './riddleClues';
export type {
  ReasonOther,
  ReasonWho,
  RiddleClueWords,
  RiddleDeed,
  RiddleDef,
  RiddleNeed,
  RiddleReason,
  RiddleTold,
  RiddleTuning,
} from './riddleTypes';
export * from './types';
export * from './dressingRules';

// prettier-ignore
export const buildings: readonly BuildingDef[] = [
  SB.apiary,
  Pj.bandstandBuilding,
  SB.bathHouse,
  Pj.beaconBuilding,
  SB.bellTower,
  VB.brickworks,
  B.buildersYard,
  VB.cartShed,
  TBd.clinic,
  VB.cornerShop,
  B.cottage,
  VB.farmstead,
  B.fishery,
  B.forestersLodge,
  B.gardenBed,
  SB.gate,
  SBd.glassworks,
  B.granary,
  Pj.greatBarnBuilding,
  VB.herbalist,
  He.herbalistsCottage,
  B.house,
  EB.inn,
  EB.library,
  EB.lighthouse,
  VB.marketSquare,
  B.marketStall,
  TBd.merchantHouse,
  SB.netTrap,
  SB.palisade,
  SB.pitTrap,
  EB.postOffice,
  SBd.printingPress,
  B.quarry,
  SB.riverDock,
  VB.sawmill,
  VB.school,
  B.shed,
  SBd.steamMill,
  Th.stoneBridge,
  SB.stoneWall,
  B.storehouse,
  VB.tavern,
  EB.theater,
  B.townHall,
  VB.townhouse,
  VB.tradingPost,
  Pj.villageSignBuilding,
  SB.watchHouse,
  SB.watchtower,
  B.well,
  B.windmill,
  VB.workshop,
];

// prettier-ignore
export const decor: readonly DecorDef[] = [
  D.appleTree,
  ND.arborSeat,
  TD.awning,
  D.barrels,
  D.bench,
  CD.birdTable,
  D.birdbath,
  Fe.bonfire,
  Wi.brambleHeap,
  VD.brazier,
  Fe.bunting,
  VD.cafeTable,
  TD.candleStand,
  CD.carvedHedgehog,
  MD.carvedStone,
  D.cherryTree,
  TDe.coldFrame,
  Sh.countyCup,
  D.crates,
  Wi.cuppedStone,
  D.curvedBench,
  TDe.deckChairs,
  CD.dovecote,
  CD.duckPond,
  D.fence,
  TDe.festivalPole,
  Fe.festivalStage,
  Fe.festivalStall,
  Fe.festivalTable,
  Fe.flowerArch,
  D.flowerBed,
  VD.flowerCart,
  FD.flowerTrellis,
  CD.foundersStatue,
  VD.fountain,
  CD.gardenBridge,
  TDe.gardenGate,
  TDe.gasLamp,
  Th.gateBanner,
  Mk.gatePlaque,
  CD.gazebo,
  Wi.giantCrown,
  Wi.giantRoots,
  Wi.giantTrunk,
  Wi.gravelHeap,
  CD.hammock,
  TDe.hangingBasket,
  D.hangingLantern,
  D.hedge,
  D.herbPlanter,
  OT.heritagePlaque,
  Mk.highWaterPost,
  Bk.honeyStand,
  TDe.ironBench,
  TDe.ironRailing,
  VD.lampPost,
  D.lantern,
  Wi.leaningStone,
  CD.logSeat,
  Th.lookoutBench,
  Wi.looseStone,
  Wi.lowSnowdrift,
  D.lowWall,
  VD.maypole,
  Si.millstoneBench,
  CD.moonBench,
  D.mooringPost,
  VD.noticeBoard,
  Du.oakRail,
  Le.oldShrine,
  Le.oldSummerhouse,
  OT.oldTownLantern,
  MD.ornamentalTree,
  TDe.owlBox,
  FD.paintedShopSign,
  ND.pearTree,
  CD.picnicBlanket,
  D.planter,
  D.planterWall,
  Du.plaqueBells,
  Du.plaqueBridge,
  Du.plaqueFrame,
  Du.plaqueLamps,
  Du.plaqueOak,
  Sh.prizeMarrow,
  CD.pumpkinPile,
  FD.rainBarrel,
  CD.readingNook,
  ND.reedBed,
  D.ringBench,
  Si.roseArch,
  TDe.rowingBoat,
  CD.scarecrow,
  ND.seeSaw,
  TD.settle,
  D.signpost,
  CD.skepStand,
  Wi.snowdrift,
  Ck.streetClock,
  CD.sundial,
  ND.swing,
  CD.swingSeat,
  FD.toolRack,
  CD.topiary,
  Wi.valleySpring,
  Si.waysideShrine,
  FD.weathervane,
  D.wildflowerVerge,
  D.wildflowers,
  CD.wishingWell,
  Mk.wolfStone,
];

// prettier-ignore
export const roads: readonly RoadDef[] = [
  R.lane,
  R.path,
  R.street,
];

// prettier-ignore
export const trees: readonly TreeDef[] = [
  T.birch,
  T.maple,
  T.oak,
  T.pine,
  T.poplar,
  T.rowan,
  T.willow,
];

/**
 * APPEND-ONLY from R1.0. Never reorder or remove: saves store per-good arrays by these indexes. The
 * order is docs/spec/13-ledger.md's list of the sixteen goods; R3.0 appended the nine masters' goods
 * after cider, and I4.0 coal, glass and tea after them.
 */
// prettier-ignore
export const goods: readonly GoodDef[] = [
  G.grain,
  G.vegetables,
  G.fruit,
  G.fish,
  G.cheese,
  G.bread,
  G.firewood,
  G.timber,
  G.stone,
  G.brick,
  G.wool,
  G.cloth,
  G.furniture,
  G.candles,
  G.honey,
  G.cider,
  // The nine masters' goods.
  G.pies,
  G.butter,
  G.jam,
  G.cordial,
  G.mead,
  G.coats,
  G.toys,
  G.soap,
  G.smokedFish,
  // The Town's goods (I4.0).
  G.coal,
  G.glass,
  G.tea,
];

// prettier-ignore
export const species: readonly SpeciesDef[] = [
  Sp.badger,
  Sp.fox,
  Sp.hedgehog,
  Sp.mouse,
  Sp.otter,
  Sp.rabbit,
  Sp.squirrel,
];

// prettier-ignore
export const traits: readonly TraitDef[] = [
  Tr.artistic,
  Tr.bookish,
  Tr.cheerful,
  Tr.curious,
  Tr.earlyBird,
  Tr.generous,
  Tr.greenFingered,
  Tr.grumpy,
  Tr.homebody,
  Tr.nightOwl,
  Tr.practical,
  Tr.reformed,
  Tr.romantic,
  Tr.shy,
  Tr.sporty,
  Tr.sweetTooth,
  Tr.thrifty,
];

// prettier-ignore
export const wishes: readonly WishTemplate[] = [
  W.aBenchByThePond,
  W.aBirdTable,
  W.aDovecote,
  W.aGardenPlot,
  W.aHedge,
  W.aHotBath,
  W.aLampAtTheWell,
  W.aLibraryNearHome,
  W.aPondInSight,
  W.aProperPath,
  W.aRainBarrel,
  W.aSeatAtTheTavern,
  W.aSecondWell,
  W.aSwing,
  W.aWellCloser,
  W.aWinterFire,
  W.aWoodpile,
  W.applesByTheDoor,
  W.bakeryNearby,
  W.beesForTheGarden,
  W.blossomByTheDoor,
  W.candlesForTheDark,
  W.cheeseOnTheStall,
  W.ciderForTheEvenings,
  W.clothForWinter,
  W.flowersOnTheLane,
  W.freshFish,
  W.fruitInSeason,
  W.honeyForTheToast,
  W.lanternOnMyWayHome,
  W.marketNearerHome,
  W.neighbors,
  W.quietPlease,
  W.riverBench,
  W.shadeAtTheMarket,
  W.skatingLantern,
  W.somethingForTheCough,
  W.somewhereForTheDucks,
  W.somewhereToSit,
  W.springGreens,
  W.theFiddle,
  W.theSchoolBell,
  W.treeByMyWindow,
];

// prettier-ignore
export const patterns: readonly PatternDef[] = [
  TP.allotments,
  TP.arcadeStreet,
  TP.bandstandOnGreen,
  VP.bridgeCrossing,
  SP.childrensCorner,
  VP.cornerCafe,
  TP.festivalGround,
  P.hedgerowLane,
  P.kitchenGarden,
  P.lanternWalk,
  VP.marketCross,
  OT.oldTown,
  TP.oldTreeSanctuary,
  SP.orchardPath,
  P.pocketPark,
  SP.pondGarden,
  P.promenadeByTheWater,
  TP.quietLane,
  SP.readingNook,
  TP.riversideSteps,
  P.sittingWall,
  VP.smallSquare,
  SP.townGate,
  P.treePlace,
  VP.villageGreen,
  SP.watchLookout,
  P.wellGatheringPlace,
  VP.windowGardens,
];

// prettier-ignore
export const achievements: readonly AchievementDef[] = [
  A.aSeatForEveryone,
  TA.aTownNow,
  A.aTownThatBuildsItself,
  SA.aWinterWithoutImports,
  A.balancedBooks,
  A.breadOnTheTable,
  A.builtTogether,
  TA.contractKept,
  A.everyDoorAName,
  SA.fieldNotes,
  TA.fifteenMinuteTownFeat,
  A.firstFootsteps,
  SA.fiveStars,
  A.hearthAndHome,
  A.lamplightersRound,
  A.madeTogether,
  A.marketDay,
  A.masterOfTheHouse,
  A.mindTheGap,
  TA.oldFriends,
  A.outOfAnEvening,
  A.plankByPlank,
  A.porridgeNoMore,
  TA.reformed,
  SA.theFirstWinter,
  SA.theGateHeld,
  A.theLongWalkHome,
  SA.theRiverRunsClean,
  SA.warmHearths,
  A.wellMet,
  A.wishesGranted,
];

// prettier-ignore
export const chronicle: readonly ChronicleTemplate[] = [
  C.achievement,
  Mk.anniversaryPage,
  Th.banditHome,
  Th.banditSent,
  Pj.barnDance,
  Pe.benchAskedFor,
  L.birth,
  C.businessGrew,
  Cl.calling,
  SC.circus,
  SC.coldSnap,
  FC.commissionDone,
  Pe.customSettled,
  Du.duetBells,
  Du.duetBridge,
  Du.duetFrame,
  Du.duetLamps,
  Du.duetOak,
  eraBegan,
  FC.festival,
  FC.firstBoat,
  SC.firstFrost,
  C.firstOf,
  Ga.firstPicnic,
  ND.firstSighting,
  Ga.firstTea,
  SC.firstWinter,
  SC.flood,
  C.founding,
  Gu.guideDone,
  Gu.guideDoneSolo,
  C.householdArrived,
  C.householdLeft,
  Ma.masterLost,
  Ma.masterMade,
  Ma.masterStory,
  C.patternDiscovered,
  Pe.petitionPutOff,
  Pj.projectCancelled,
  Pj.projectDone,
  Pj.projectStarted,
  Th.raidHeld,
  Th.raidLost,
  Th.raidRepelled,
  L.rankUp,
  MF.remembered,
  FC.renownLevel,
  L.seaside,
  Ri.riddleKept,
  Ri.riddlePaid,
  Ri.riddleStopped,
  Ri.riddleTold,
  UC.seasonNamed,
  C.seasonSummary,
  FC.shopOpened,
  Sh.showChronicle,
  Sh.showBest,
  Sh.showNone,
  C.specializedGrew,
  C.specializedShrank,
  L.storyArrived,
  L.storyFinale,
  C.threatDial,
  TB.townBookPage,
  Td.tradeCalled,
  SC.trialFailed,
  SC.trialPassed,
  UC.undertaking,
  Wi.valleyTurn,
  L.wedding,
  UC.writersChapter,
  C.wishesDigest,
  Th.wolves,
  Th.wolvesHowl,
];

// prettier-ignore
export const swatches: readonly SwatchDef[] = [
  Sw.accentMustard,
  Sw.accentNavy,
  Sw.accentRed,
  Sw.accentTeal,
  Sw.accentWhite,
  Sw.flowersButtercup,
  Sw.flowersCornflower,
  Sw.flowersCream,
  Sw.flowersGeranium,
  Sw.flowersMixed,
  Sw.flowersRose,
  Sw.materialShingle,
  Sw.materialSlate,
  Sw.materialThatch,
  Sw.materialTile,
  Sw.roofMoss,
  Sw.roofPlum,
  Sw.roofSlate,
  Sw.roofTerracotta,
  Sw.roofThatch,
  Sw.wallBrick,
  Sw.wallButter,
  Sw.wallCream,
  Sw.wallRose,
  Sw.wallSage,
  Sw.wallSky,
  Sw.wallStone,
];

// prettier-ignore
export const zones: readonly ZoneDef[] = [
  Z.crafts,
  Z.farms,
  Z.homesLow,
  Z.homesMedium,
  Z.shops,
];

// prettier-ignore
export const baskets: readonly NeedsBasket[] = [
  Ba.craftsfolk,
  Ba.merchant,
  Ba.settler,
];

// prettier-ignore
export const neighbors: readonly NeighborDef[] = [
  N.millhaven,
  N.stonecross,
  // Appended last: a neighbor's content index seeds its price drift.
  N.portAmberly,
];

// prettier-ignore
export const innovations: readonly InnovationDef[] = [
  I.barometer,
  I.brickKiln,
  I.carts,
  I.cobbles,
  I.glassworks,
  I.printingPress,
  I.seedDrill,
  I.steamEngine,
  I.waterWheel,
  I.wheelbarrows,
];

// prettier-ignore
export const charters: readonly CharterDef[] = [
  Ch.townCharter,
  Ch.villageCharter,
];

/** APPEND-ONLY since C5.0 (like goods): conditions name arcs by id, but keep old indexes stable too. */
// prettier-ignore
export const stories: readonly StoryArc[] = [
  Sr.inventor,
  Sr.merchant,
  Sr.musician,
  He.herbalist,
  Sm.stonemason,
  Bk.beekeeper,
  Ck.clockmaker,
  Cp.captain,
];

// prettier-ignore
export const carts: readonly CartDef[] = [
  Ca.cart,
];

// prettier-ignore
// Sorted like every registry: the growth pass picks only from the styles of the eras the valley has
// reached (stylesOpen), so the Old Age's four keep their order among themselves.
export const styles: readonly DistrictStyleDef[] = [
  St.brick,
  St.crescent,
  St.plaster,
  St.stone,
  St.terrace,
  St.timber,
];

/** In SeasonIndex order (spring 0 to winter 3), not alphabetical. */
// prettier-ignore
export const seasons: readonly SeasonDef[] = [
  Se.spring,
  Se.summer,
  Se.autumn,
  Se.winter,
];

// prettier-ignore
export const weather: readonly WeatherDef[] = [
  Se.clear,
  Se.cloudy,
  Se.fog,
  Se.heat,
  Se.rain,
  Se.snow,
  Se.storm,
];

// prettier-ignore
export const events: readonly EventDef[] = [
  Se.circus,
  Se.coldSnap,
  Se.drought,
  Se.earlyFrost,
  Se.flood,
  Se.passClosed,
];

// prettier-ignore
export const festivals: readonly FestivalDef[] = [
  Fe.blossomFair,
  Fe.harvestSupper,
  Fe.hearthFeast,
  Fe.lanternNight,
];

// prettier-ignore
export const twists: readonly FestivalTwistDef[] = [
  CT.anniversaryGateNight,
  CT.anniversaryHighWaterDay,
  CT.anniversaryWolfStoneNight,
  Fe.costumeParade,
  CT.customBuntingSeason,
  CT.customEveningWalk,
  CT.customGreenEvenings,
  CT.customLanternRound,
  CT.customLongTable,
  CT.customMarketNight,
  CT.customOrchardStroll,
  CT.customPondEvening,
  CT.customPromenade,
  CT.customSquareNight,
  CT.customTavernNight,
  CT.customWellGathering,
  CT.customWinterFires,
  Fe.harvestDisplay,
  Fe.lanternsOnTheWater,
  Fe.pieContest,
  Fe.snowSculptures,
];

/** C5C writes about 30 species (one line each, alphabetical). */
// prettier-ignore
export const wildlife: readonly WildlifeDef[] = [
  Na.blueTit,
  Na.bumblebee,
  Na.commonBlue,
  Na.commonFrog,
  Na.commonToad,
  Na.dragonfly,
  Na.elephantHawkMoth,
  Na.firefly,
  Na.gardenSnail,
  Na.glowWorm,
  Na.goldfinch,
  Na.greatSpottedWoodpecker,
  Na.greyHeron,
  Na.honeybee,
  Na.kingfisher,
  Na.ladybird,
  Na.mallard,
  Na.muteSwan,
  Na.peacockButterfly,
  Na.perch,
  Na.pipistrelle,
  Na.robin,
  Na.roeDeer,
  Na.smoothNewt,
  Na.songThrush,
  Na.stagBeetle,
  Na.stoat,
  Na.swallow,
  Na.tawnyOwl,
  Na.trout,
  Na.waterVole,
  Na.wren,
];

// prettier-ignore
export const threats: readonly ThreatDef[] = [
  Se.bandits,
  Se.wolves,
];

/** C5C writes the modules (one line each, alphabetical). */
// prettier-ignore
export const modules: readonly ModuleDef[] = [
  Na.arcade,
  Na.balcony,
  Na.bayWindow,
  Na.dormer,
  Na.extraFloor,
  Na.flowerBoxes,
  Na.ivy,
  Na.porch,
  Na.tower,
];

/** C5B writes the commissions (one line each, alphabetical). */
// prettier-ignore
export const commissions: readonly CommissionDef[] = [
  Co.countySurveyor,
  Co.millhavenBread,
  Co.millhavenBrick,
  Co.millhavenCordial,
  Co.millhavenFurniture,
  Co.millhavenMead,
  Co.millhavenSoap,
  Co.millhavenToys,
  Co.minstrelCandles,
  Co.stonecrossButter,
  Co.stonecrossCheese,
  Co.stonecrossCloth,
  Co.stonecrossCoats,
  Co.stonecrossFish,
  Co.stonecrossGrain,
  Co.stonecrossHoney,
  Co.stonecrossJam,
  Co.stonecrossPies,
  Co.stonecrossSmokedFish,
  Co.stonecrossTimber,
  Co.theDowager,
];

/** In level order, 0 to 5. */
// prettier-ignore
export const renown: readonly RenownDef[] = [
  Se.renown0,
  Se.renown1,
  Se.renown2,
  Se.renown3,
  Se.renown4,
  Se.renown5,
];

// prettier-ignore
export const trades: readonly TradeDef[] = [
  Td.baker,
  Td.carpenter,
  Td.chandler,
  Td.ciderMaker,
  Td.dairy,
  Td.grainFarm,
  Td.hives,
  Td.marketGarden,
  Td.orchard,
  Td.sheepRun,
  Td.shop,
  Td.weaver,
];

function byId<T extends { id: string }>(list: readonly T[]): ReadonlyMap<string, T> {
  return new Map(list.map((item) => [item.id, item]));
}

// prettier-ignore
export const masters: readonly MasterDef[] = [
  Ma.baker,
  Ma.bandstand,
  Ma.carpenter,
  Ma.chandler,
  Ma.ciderMaker,
  Ma.dairy,
  Ma.fishery,
  Ma.forestersLodge,
  Ma.grainFarm,
  Ma.hives,
  Ma.marketGarden,
  Ma.orchard,
  Ma.quarry,
  Ma.sheepRun,
  Ma.shop,
  Ma.weaver,
  Ma.windmill,
];

// prettier-ignore
export const specialties: readonly SpecialtyDef[] = [
  TB.bridgeCrossingCider,
  TB.cornerCafeCordial,
  TB.cornerCafePies,
  TB.hedgerowLaneHoney,
  TB.lanternWalkHoney,
  TB.lanternWalkMead,
  TB.marketCrossCider,
  TB.marketCrossPies,
  TB.orchardPathCider,
  TB.orchardPathJam,
  TB.pocketParkHoney,
  TB.pondGardenHoney,
  TB.promenadeCordial,
  TB.readingNookCordial,
  TB.sittingWallMead,
  TB.smallSquareCider,
  TB.townGateMead,
  TB.villageGreenPies,
  TB.watchLookoutMead,
  TB.wellGatheringCider,
  TB.windowGardensJam,
];

// prettier-ignore
export const customs: readonly CustomDef[] = [
  TB.buntingSeason,
  TB.eveningWalk,
  TB.greenEvenings,
  TB.lanternRound,
  TB.longTable,
  TB.marketNight,
  TB.orchardStroll,
  TB.pondEvening,
  TB.promenade,
  TB.squareNight,
  TB.tavernNight,
  TB.wellGathering,
  TB.winterFires,
];

/** The anniversaries a mark's memorial can become, one line each in id order (never in `customs`). */
// prettier-ignore
export const anniversaries: readonly CustomDef[] = [
  TB.gateNight,
  TB.highWaterDay,
  TB.wolfStoneNight,
];

// prettier-ignore
export const callings: readonly CallingDef[] = [
  Cl.gardenVillage,
  Cl.millTown,
  Cl.pilgrimsRest,
];

/** Village projects, one line each in id order (P7I writes them). */
// prettier-ignore
export const projects: readonly ProjectDef[] = [
  Pj.bandstand,
  Pj.barnRaising,
  Pj.beacon,
  Pj.villageSign,
];

/** The County Show (P7J writes it); null until then. */
export const show: ShowDef | null = Sh.countyShow;

/** APPEND-ONLY: in the sim's GAP_KINDS order. */
// prettier-ignore
export const leans: readonly LeanDef[] = [
  Le.garden,
  Le.plain,
  Le.river,
  Le.shrine,
  Le.works,
];

// prettier-ignore
export const gaps: readonly GapDef[] = [
  Gp.nothingToSell,
  Gp.nobodyPasses,
  Gp.nowhereToGo,
  Gp.shortOfSupplies,
  Gp.darkDoor,
];

/** The district policies, sorted by id. */
// prettier-ignore
export const districtPolicies: readonly DistrictPolicyDef[] = [
  Di.garden,
  Di.market,
  Di.mill,
  Di.oldTown,
];

export const content: Content = {
  buildings,
  decor,
  roads,
  trees,
  buildingById: byId(buildings),
  decorById: byId(decor),
  roadById: byId(roads),
  treeById: byId(trees),
  goods,
  goodById: byId(goods),
  goodIndex: new Map(goods.map((g, i) => [g.id, i])),
  species,
  speciesById: byId(species),
  traits,
  traitById: byId(traits),
  familyNames,
  wishes,
  foundingWishes,
  wishById: byId([...wishes, ...foundingWishes]),
  patterns,
  patternById: byId(patterns),
  achievements,
  achievementById: byId(achievements),
  chronicle,
  chronicleByKind: new Map(chronicle.map((c) => [c.kind, c])),
  swatches,
  zones,
  zoneById: byId(zones),
  zoneByValue: new Map(zones.map((z) => [z.layerValue, z])),
  baskets,
  basketByTier: new Map(baskets.map((b) => [b.tier, b])),
  flavorLikes: Ba.flavorLikes,
  neighbors,
  neighborById: byId(neighbors),
  innovations,
  innovationById: byId(innovations),
  charters,
  charterById: byId(charters),
  stories,
  storyById: byId(stories),
  carts,
  cartById: byId(carts),
  styles,
  styleById: byId(styles),
  seasons,
  weather,
  weatherById: byId(weather),
  events,
  eventById: byId(events),
  festivals,
  festivalById: byId(festivals),
  twists,
  twistById: byId(twists),
  wildlife,
  wildlifeById: byId(wildlife),
  threats,
  threatById: byId(threats),
  modules,
  moduleById: byId(modules),
  habitats: Na.habitats,
  habitatSources: Na.habitatSources,
  commissions,
  commissionById: byId(commissions),
  renown,
  guide: Gu.firstDays,
  dressing: Dr.dressingSteps,
  dressingRules: DrR.dressingRules,
  trades,
  tradeById: byId(trades),
  places: PLACES,
  gaps,
  gapByKind: new Map(gaps.map((g) => [g.kind, g])),
  supplies: SUPPLIES,
  masters,
  masterByOf: new Map(masters.map((m) => [m.of, m])),
  mastery: Ma.MASTERY,
  specialties,
  specialtyById: byId(specialties),
  customs,
  customById: byId(customs),
  anniversaries,
  anniversaryById: byId(anniversaries),
  townBook: TB.TOWN_BOOK,
  callings,
  callingById: byId(callings),
  projects,
  projectById: byId(projects),
  show,
  leans,
  leanById: byId(leans),
  era: ERA,
  steam: STEAM,
  districtPolicies,
  districtPolicyById: byId(districtPolicies),
  districts: Di.DISTRICTS,
  agreements: AGREEMENTS,
  tourism: TOURISM,
};
