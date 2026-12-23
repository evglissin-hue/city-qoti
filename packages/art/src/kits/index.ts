// Art kit registry: one line per kit, in alphabetical order by id. Content defs name their kit
// in `art.kit`; the client test checks that every one of them exists here.
import * as An from './animals';
import * as B from './buildings';
import * as Bz from './business';
import * as Cg from './callings';
import * as Cp from './centerpieces';
import * as Cs from './countryside';
import * as Cz from './cozy';
import * as D from './decor';
import * as Df from './defenses';
import * as Ep from './eveningPlaces';
import * as Fe from './festival';
import * as Fd from './fineDecor';
import * as Ga from './gatherings';
import * as Gd from './garden';
import * as Gy from './gardens';
import * as Gn from './greens';
import * as G from './goods';
import * as Gr from './grown';
import * as Hm from './homes';
import * as Ke from './keepsakes';
import * as Lm from './lamplight';
import * as Md from './masterDecor';
import * as Ms from './masterSign';
import * as Mm from './memorials';
import * as N from './nature';
import * as Ng from './nearGround';
import * as Pj from './projects';
import * as R from './residents';
import * as Sh from './show';
import * as Sp from './specialized';
import * as Sw from './steamWorks';
import * as Sd from './storyDecor';
import * as Sv from './services';
import * as T from './trees';
import * as Ts from './townServices';
import * as Tr from './trades';
import * as TD from './tradeDecor';
import * as Ve from './vehicles';
import type { Kit } from './types';
import * as V from './village';
import * as W from './workplaces';
import * as Y from './yard';

// prettier-ignore
export const kits: readonly Kit[] = [
  Tr.apiaryKit,
  D.appleTree,
  Gn.arborSeat,
  TD.awning,
  Gy.backGarden,
  W.bakeryKit,
  Pj.bandstandKit,
  D.barrels,
  Tr.bathHouseKit,
  Pj.beaconKit,
  Df.bellTowerKit,
  D.bench,
  T.birch,
  Cz.birdTable,
  Gd.birdbath,
  D.bollard,
  Fe.bonfire,
  N.boulder,
  Lm.brazier,
  V.brickKilnKit,
  Sp.brickworksKit,
  W.buildersYardKit,
  Fe.bunting,
  N.bush,
  Fd.cafeTable,
  TD.candleStand,
  Tr.carpenterKit,
  Ve.cart,
  Sv.cartShedKit,
  Cz.carvedHedgehog,
  Md.carvedStone,
  Tr.chandlerKit,
  V.cheesemakerKit,
  D.cherryTree,
  V.choppingShedKit,
  V.ciderPressKit,
  V.clayPitKit,
  Ts.clinicKit,
  Gd.coldFrame,
  Gr.cottage,
  Sh.countyCup,
  An.cowKit,
  D.crates,
  Gd.curvedBench,
  V.dairyKit,
  Ng.dandelion,
  Gd.deckChairs,
  Cz.dovecote,
  Cp.duckPond,
  Ng.fallenLeaves,
  N.fallenLog,
  W.farmhouseKit,
  Bz.farmstead,
  D.fence,
  N.fern,
  Fe.festivalPole,
  Fe.festivalStage,
  Fe.festivalStall,
  Fe.festivalTable,
  Cs.fieldGate,
  Cs.fieldWall,
  W.fishersHutKit,
  Fe.flowerArch,
  D.flowerBed,
  Fd.flowerCart,
  Fd.flowerTrellis,
  T.forestFloor,
  W.forestersLodgeKit,
  Cz.foundersStatue,
  Cp.fountain,
  Cz.gardenBridge,
  Gd.gardenGate,
  Lm.gasLampKit,
  Df.gateKitDef,
  Df.gateBanner,
  Mm.gatePlaque,
  Cp.gazebo,
  Sw.glassworksKit,
  G.goodsAppleCrate,
  G.goodsCandleRack,
  G.goodsChurns,
  G.goodsDisplay,
  G.goodsFishRack,
  G.goodsFleece,
  G.goodsSacks,
  Ke.keepsakeBraid,
  Ke.keepsakeCap,
  Ke.keepsakeChalk,
  Ke.keepsakeCork,
  Ke.keepsakeFeather,
  Ke.keepsakeFlower,
  Ke.keepsakeHorseshoe,
  Ke.keepsakeInitials,
  Ke.keepsakePaper,
  Ke.keepsakePebble,
  Ke.keepsakeRibbon,
  Ke.keepsakeRope,
  Ke.keepsakeSpoon,
  Ke.keepsakeStake,
  Ke.keepsakeStar,
  Sp.granaryKit,
  N.grassTuft,
  Pj.greatBarnKit,
  Cz.hammock,
  G.handcart,
  Gd.hangingBasket,
  Gd.hangingLantern,
  D.hedge,
  T.hedgerow,
  V.herbGardenKit,
  Gd.herbPlanter,
  Sv.herbalistKit,
  Tr.herbalistsCottageKit,
  Fd.heritagePlaqueKit,
  Mm.highWaterPost,
  Sd.honeyStand,
  B.house2,
  Ep.innKit,
  D.ironBench,
  D.ironRailing,
  Fd.lampPost,
  D.lantern,
  Ts.libraryKit,
  Ep.lighthouseKit,
  N.lilyPads,
  Cz.logSeat,
  Df.lookoutBench,
  D.lowWall,
  T.maple,
  Sp.marketSquareKit,
  W.marketStallKit,
  N.marshFlower,
  Ms.masterSign,
  Fd.maypole,
  N.meadowTuft,
  Gr.merchantHouse,
  Cg.millstoneBench,
  Ng.molehill,
  Cz.moonBench,
  Gd.mooringPost,
  Ng.mossCushion,
  N.mushrooms,
  Df.netTrapKit,
  Fd.noticeBoard,
  T.oak,
  Gd.oldTownLanternKit,
  V.orchardKit,
  Cp.ornamentalTree,
  Gd.owlBox,
  Df.palisadeKit,
  Gn.pearTree,
  N.pebbles,
  Cz.picnicBlanket,
  Ga.picnicHamper,
  Tr.pieShopKit,
  T.pine,
  Ng.pineLitter,
  Df.pitTrapKit,
  D.planter,
  Gd.planterWall,
  An.ponyKit,
  T.poplar,
  Ts.postOfficeKit,
  Sw.printingPressKit,
  Sh.prizeMarrow,
  Cz.pumpkinPile,
  W.quarryKit,
  Fd.rainBarrel,
  Cz.readingNook,
  Gn.reedBed,
  N.reeds,
  R.resident,
  Gd.ringBench,
  Tr.riverDockKit,
  N.rock,
  Cg.roseArch,
  T.rowan,
  Gd.rowingBoat,
  N.rushes,
  W.sawpitKit,
  Cz.scarecrow,
  Sv.schoolKit,
  N.sedge,
  Gn.seeSaw,
  TD.settle,
  B.shed,
  An.sheepKit,
  V.sheepPastureKit,
  Bz.shop,
  Fd.paintedShopSign,
  D.signpost,
  Cz.skepStand,
  V.smithyKit,
  V.spinnerKit,
  Sw.steamMillKit,
  Tr.stoneBridgeKit,
  Df.stoneWallKit,
  W.storehouseKit,
  Sd.streetClock,
  D.streetLamp,
  Cz.sundial,
  Gn.swing,
  Cz.swingSeat,
  Tr.tailorKit,
  Sv.tavernKit,
  Ga.teaStool,
  Ga.teaTable,
  Ep.theaterKit,
  Fd.toolRack,
  Cp.topiary,
  B.townHall,
  Gr.townhouse,
  Sv.tradingPostKit,
  W.vegetablePlotKit,
  Pj.villageSignKit,
  Df.watchHouseKit,
  Df.watchtowerKit,
  Cg.waysideShrine,
  Fd.weathervane,
  V.weaverKit,
  B.well,
  Gd.wildflowerDrift,
  Gd.wildflowerVerge,
  N.wildflowers,
  T.willow,
  B.windmill,
  Cp.wishingWell,
  Mm.wolfStone,
  W.woodcutterKit,
  Bz.workshop,
  Y.yardAwning,
  Y.yardBoots,
  Y.yardCat,
  Y.yardChairHalf,
  Y.yardChoppingBlock,
  Y.yardClothFrame,
  Hm.yardCorn,
  Hm.yardDoorLantern,
  Hm.yardEavesGarland,
  Hm.yardElderBench,
  Hm.yardHandcart,
  Y.yardLamp,
  Y.yardLoafTray,
  Y.yardNets,
  Hm.yardPots,
  Y.yardPram,
  Hm.yardPumpkins,
  Hm.yardSheaf,
  Y.yardSign,
  Y.yardSillLamp,
  Y.yardSkep,
  Hm.yardSwingFrame,
  Hm.yardToys,
  Y.yardWashingLine,
  Y.yardWaterButt,
  Y.yardWheelbarrow,
  Hm.yardWindowCandle,
  Y.yardWoodpile,
  Hm.yardWreath,
];

export const kitById: ReadonlyMap<string, Kit> = new Map(kits.map((k) => [k.id, k]));

/**
 * The kit a def draws with. I3 defs name a stand-in kit in `art.kit` and the kit they are
 * meant to draw with in `art.params.kit`; once that kit exists it is the one, so content
 * never has to change when the art lands.
 */
export function artKitId(art: { kit: string; params?: Record<string, unknown> }): string {
  const want = art.params?.kit;
  return typeof want === 'string' && kitById.has(want) ? want : art.kit;
}

export { WALL_KITS } from './defenses';

export type { Kit, KitAnchors, KitBuildOptions, KitPart } from './types';
