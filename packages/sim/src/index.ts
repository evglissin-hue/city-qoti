// @qoti/sim public API: contracts, the deterministic simulation and its shared helpers.
export type * from './contracts';
export * from './constants';

export { cyrb128 } from './rng/cyrb128';
export { sfc32Next } from './rng/sfc32';
export { RNG_STREAMS, rngFromSeed, seedStream, seedStreams, StreamRng, streamIndex } from './rng/streams';

export { DecorGrid } from './map/decorGrid';
export { DIR_COS, DIR_SIN, rotationForDirection } from './map/directions';
export { Dirty } from './map/dirty';
export {
  clampRect,
  copyRect,
  createLayers,
  Deposit,
  Flags,
  inBounds,
  INT32_LAYERS,
  LAYER_NAMES,
  UINT16_LAYERS,
  pasteRect,
  Road,
  Terrain,
  tilesRect,
  TREE_MATURE,
  TREE_SPECIES,
  treeSpecies,
  treeStage,
  treeValue,
  Water,
} from './map/layers';
export { createStateReader } from './map/reader';
export { generateValley, type GeneratedValley, valleyNameFor } from './map/worldgen';

export * from './rules';

export { ALLOWED_WHEN_APART, commandHandlers, ensureSeat, handlerFor } from './commands';
export type { AnyHandler, HandlerFor } from './commands';
export { pipeline, systems } from './systems';
export { calendar, type CalendarDate } from './systems/clock/calendar';

export {
  advanceTo,
  applyTurn,
  applyTurns,
  createTickCtx,
  effectiveSpeed,
  executeCommand,
  isLingeringDusk,
  runTick,
  type SimCtx,
} from './turn';
export {
  achievementView,
  budgetView,
  buildingView,
  buildView,
  chronicleView,
  clockView,
  constructionProgress,
  constructionStage,
  decorView,
  fillText,
  goodPairs,
  householdView,
  keepsNoGoods,
  moodBand,
  nameOf,
  noteView,
  patternView,
  residentName,
  residentView,
  runtimeView,
  seatView,
  stocksView,
  townStock,
  townView,
  wishView,
  workforceView,
} from './view';
export { agentFrame, agentPose, readAgentRow } from './view/agents';
export {
  awayLetter,
  buildingDetail,
  inspect,
  residentDetail,
  type InspectKind,
  type InspectResult,
} from './view/inspect';
export { evaluate, type Binding } from './conditions';
export { achievable, placeableNow } from './systems/hearth/wishes/achievable';
export { gapAchievable } from './systems/gaps/achievable';
export { GARDEN_BED_REACH, gardenBedReaches, gardenFlavors } from './systems/hearth/garden';
export { handsSpiral, HealthWatch, type HealthIssue, type HealthKind } from './view/health';

export { base64ToBytes, bytesToBase64 } from './state/base64';
export { emptyCommunitySlices, SHOW_YEARS_KEPT } from './state/community';
export { createValley, createWorld, defaultSettings } from './state/create';
export { emptyGatheringsSlices } from './state/gatherings';
export { emptyOneValleySlices, markOf, sortMarks } from './state/onevalley';
export { emptyTurnOut } from './state/community';
export { createRuntime, emptyHamletSlices, goodsArray, isStandard } from './state/hamlet';
export { insertBuilding } from './state/place';
export { START_GOODS } from './systems/economy/start';
export { settleHousehold } from './systems/residents/lifecycle';
export { economyDial, type EconomyDial } from './systems/economy/dial';
export { LEVEL_DOWN_DAYS, LEVEL_UP_DAYS, SHOP_CUSTOMERS } from './systems/levels';
export { fieldCost, placementCost, roadCost } from './systems/economy/api';
// Whether a priced piece can be paid for now (the bench's Hearth asks before it places one).
export { decorBlocked } from './systems/economy/decorCost';
export { nearestOutletWithFood, outletFood, takeFromOutlet } from './systems/economy/outlets';
// Meals: the pantry and the shelf, read by the bench's meal trace.
export { foodIndexes, pantryFood } from './systems/residents/needs';
export { outletFree } from './systems/market/api';
export {
  BARN_DANCE,
  barnDanceDay,
  nextWorkDay,
  restDay,
  spareHands,
  WORK_FROM,
  WORK_TO,
} from './systems/projects/api';
export { onTheSlate } from './systems/market/baskets';
export { doorTile } from './systems/movement/api';
export {
  CROP_RIPE,
  CROP_STAGE_SHIFT,
  FIELD_RANGE,
  FIELD_TILES_PER_WORKER,
  fieldCap,
  fieldTileProblem,
} from './systems/production/fields';
export { soilPermille } from './systems/production/soil';
export {
  charterView,
  creditLimit,
  innovationView,
  leversView,
  loansOwed,
  loansView,
  lotView,
  marketView,
  nextRank,
  planView,
  regionalPrice,
  requestText,
  requestView,
  storyLetter,
  storyView,
  tierCounts,
  tradeView,
  wagesAt,
} from './view';
export { foodDays, goodsAtMarket } from './conditions';
export { findRoute } from './conditions/route';
export { emptyVillageSlices, hasInnovation, rankAtLeast } from './state/village';
export { moneyBalance, moneyInside, pay, type Purse } from './systems/economy/money';
export { buy, marketOpen, outletsWith, priceOf, sell, tillPrice } from './systems/market/api';
export { basketScore, likeHalves } from './systems/market/baskets';
export { coverOf, multiplierFor, stepPrice, targetPrice } from './systems/market/prices';
export { incomeTax, wageBill } from './systems/market/wages';
export { expenses, income } from './systems/economy';
// The carrier's prices and terms, in place of the caravans' (postBuyPrice, postSellPrice).
export {
  carrierBuyPrice,
  carrierSellPrice,
  carrierTerms,
  tradingPost,
  type CarrierTerms,
} from './systems/carrier/terms';
export { carrierDay } from './systems/carrier';
// A good's standing, for the tuner and the trade page's readers.
export {
  ASKED_FOR,
  askedFor,
  BUYER_LIVELY_UNITS,
  BUYER_UNITS,
  KNOWN_FOR,
  knownFor,
  standingOf,
} from './systems/carrier/standing';
export { basketGroups, type NeedGroup } from './systems/market/baskets';
export { isLean, overdraftLimit } from './systems/loans/credit';
export { growLot, lotPlacement } from './systems/growth/api';
// The lot pass and the hourly storeys refit, for the bench.
export { zoningPass } from './systems/zoning/lots';
export { refitStoreys } from './systems/zoning/storeys';
export { cartAt, cartRoute, cartTile, requestCartMove } from './systems/traffic/api';
// Growth, traffic, desire paths and stairs for the client (overlays, tools, previews).
export { growthDemand, growthPass, type GrowthDemand } from './systems/growth';
export { roadCapacity, roadNoise, slowdownPercent, trafficFlow } from './systems/traffic/api';
export { roadKindLocked, wantsStairs } from './systems/traffic/streets';
export { DESIRE_PATH_WEAR, desirePathTiles, WEAR_VISIBLE } from './systems/traffic/wear';
export { grantReward, storyStep } from './systems/stories/api';
// The places a story goal is measured from (the bench's story advisor reads the nearest market).
export { storyBinding } from './systems/stories';
export { countsAsBuilt, hasBuilt, meetsRequires, unlockInnovation } from './systems/innovations/api';
// The eras in order, for the client's pickers (they mirror the sim's era gate).
export { ERA_ORDER, eraIndex } from './systems/era/api';
// Services, tiers and carts for the client and the bench.
export { serviceCoverage, servedBy } from './systems/services/coverage';
export { checkTier, homeRoute, nextTier, tierProgress } from './systems/tiers/api';
export { CART_MIN_LOAD, CART_MIN_TRIP } from './systems/logistics/carts';
export { terraformCost } from './commands/terrain';
export { findById, findIndexById, removeById } from './state/entities';
export { fnv64Hex, hashState } from './state/hash';
export { deserialize, peekSaveVersion, serialize } from './state/serialize';
export {
  checkSaveVersion,
  isOldValley,
  migrateSave,
  migrations,
  OLDEST_SAVE_VERSION,
  OldValleyError,
  SAVE_VERSION,
  type Migration,
  type SaveObject,
} from './state/version';
// The zones-first Ledger's shared helpers and views.
export {
  applyRankDefaults,
  defaultSeasonPlan,
  emptyCarrier,
  emptyZonesSlices,
  familyIndex,
  familyOf,
  FOOD_GOODS,
  GOODS_BY_FAMILY,
  hasTag,
  isFood,
  jobsOf,
  levelOf,
  methodOf,
} from './state/zones';
export { balancesView } from './view/zones';
export { businessesView, businessView, isBusinessLike } from './view/businesses';
export { demandView, demandWhy } from './view/demand';
// The cross-track APIs of docs/build/r1-wave-notes.md (stubs; their owners fill them).
export { carrierBrought, winterMark } from './systems/carrier/api';
export {
  familyCover,
  familyUse,
  flavorsOnOffer,
  householdVariety,
  SHELF_GOODS,
  VARIETY_DAYS,
} from './systems/market/balances';
export {
  capacityOf,
  hasRoomFor,
  reachDistances,
  reachRoadTiles,
  served,
  servedIds,
  withinReach,
} from './systems/specialized/api';
export {
  PLACE_CALL_TILES,
  PLACE_CALLED,
  patternsCalling,
  siteNearLot,
  TRADE_DAY_HOURS,
  TRADE_PIECES_LEVEL,
  tradeGoods,
  tradeScore,
  tradesCalledBy,
} from './systems/growth/trades';
// A place calls a trade (the words the client says it in).
export { aTrade, patternNoun, tradeCalls } from './systems/growth/calls';
export { worldIndex, type WorldIndex } from './state/worldIndex';
export { SIM_VERSION } from './version.generated';
// The season views, hooks and cross-track APIs for the client and the bench.
export {
  commissionView,
  dockView,
  festivalOf,
  festivalResultView,
  festivalView,
  fieldGuideEntryView,
  fieldGuideHintsView,
  guideView,
  raidResultView,
  raidView,
  renownView,
  seasonCardView,
  threatView,
  trialView,
  watchView,
  weatherEventView,
  weatherView,
} from './view/seasons';
export { seasonReportView } from './view/season';
export { emptySeasonsSlices, markFloodplain, seasonAt, startGuide } from './state/seasons';
export { FESTIVAL_SITE_MAX, FESTIVAL_SITE_MIN } from './commands/festival';
// The gathering check, for the Gather tool's tests and the autoplayer.
export { gatheringBlocked } from './commands/gathering';
export { WATCH_BUDGET_MAX, WATCH_MAX } from './commands/watch';
export { addRenown, levelFor, renownEffect, renownLevel } from './systems/renown/api';
export { festivalMorale } from './systems/festivals/api';
// What the autoplayer's festivals advisor reads.
export {
  availableInTown,
  currentPlan,
  hasBandstand,
  inReach,
  musicianFor,
  reserveMenu,
} from './systems/festivals/api';
export { FESTIVAL_SITE_MARGIN, openGround, patternRect, siteRect } from './systems/festivals/site';
// The twists a festival may be planned with now.
export { twistOffered, twistsOffered } from './systems/festivals/twists';
export { canMeet, progressOf } from './systems/commissions';
export { BOAT_UNITS, dockSellPrice, riverDock } from './systems/dock';
export {
  forecast,
  isCold,
  isFlooded,
  isFrozen,
  larderWelcomes,
  seasonNow,
  warmthReport,
  weatherToday,
  winterDaysAhead,
  woodpileShort,
} from './systems/seasons/api';
// The floodplain test, for the autoplayer keeping off it when a flood is forecast.
export { onFloodplain } from './systems/weather';
export { habitatAt, hasSpecies, pestLoss, pollinatorFactor } from './systems/habitats/api';
// Ponds (for the ghost and the autoplayer), habitats and sightings (for benches and tools).
export {
  fillBlocked,
  pondBlocked,
  pondCost,
  POND_COST,
  POND_FERTILITY,
  POND_FILL_COST,
  POND_MAX_HEIGHT,
  POND_MAX_TILES,
  pondFillCost,
  pondSizeAfter,
} from './commands/pond';
export { CHUNKS, chunkScores, scoreChunks, updateHabitats } from './systems/nature/habitats';
export { rollSightings } from './systems/nature/wildlife';
export {
  deterrenceAt,
  deterrenceParts,
  frontOf,
  heldValue,
  isRaidActive,
  lanternLit,
  raidStartTick,
  richestStores,
  valuables,
  watchStrength,
  wealth,
} from './systems/threats/api';
// Watched ground and what a flood spares.
export {
  invalidateWatched,
  WATCHED_FOLK,
  WATCHED_PLACE_REACH,
  WATCHED_POST_REACH,
  WATCHED_USUAL,
  watchedDistance,
  watchedNow,
  watchedTiles,
  watchedTonight,
  watchedView,
} from './systems/threats/watched';
export { SPARED_ASKS, sparedBy } from './systems/weather/spared';
export {
  activeTurnOut,
  keptDoor,
  sandbagged,
  strawed,
  troubles,
  turnOutBlocked,
  turnOutView,
  TURN_OUT_ASK,
  TURN_OUT_DOOR_FROM,
  TURN_OUT_PAIR,
  TURN_OUT_STRAW,
} from './systems/projects/turnout';
export { TURN_OUT_PRIORITY } from './systems/projects/override';
// Homes that stay in while a raid's signs are out, and the dark door.
export { signsOut, STAY_IN_DISTANCE, STAY_IN_SHARE, stayInTonight } from './systems/residents/evening';
export { householdKeptIn, KEPT_IN, keptIn } from './systems/residents/keptIn';
export type { FloodToll } from './systems/weather';
// Scars and anniversaries.
export {
  ANNIVERSARY_DRAW,
  ANNIVERSARY_PAGE_YEARS,
  ANNIVERSARY_VISITORS,
  anniversaryFound,
  anniversaryYear,
  decorTile,
  MARK_REACH,
  markDateText,
  MEMORIAL_PLACE_REACH,
  memorialPiece,
  nextAnniversary,
  withinMarkReach,
} from './systems/marks/api';
export { markFlood, markRaid, markTrouble, markWolves, settleMemorials } from './systems/marks/write';
export { anniversaryPages, buildingMarkDetail, marksEditionLines, marksView } from './view/marks';
// The threat schedule, the Watch and raids, for the autoplayer, the tuner and the bench.
export { raidsPossible, SIGN_IDS, thresholdFor } from './systems/threats/pressure';
export { raidTrialNow, TRIAL_RAID_DAY, TRIAL_RAIDERS } from './systems/threats/trial';
export { DUTY_EVERY } from './systems/watch';
export { RAID_TICKS, raidTargets } from './systems/raids/run';
export { pressureBand } from './view/season/threat';
export { openDraft } from './systems/hand/draft';
export {
  BELL_NOW,
  BELLS_AT,
  BRIDGE_AT,
  BRIDGE_NOW,
  BRIDGE_WORD,
  FRAME_AT,
  greenOak,
  LAMP_DOES,
  LAMP_WORD,
  lampFrom,
  LAMPS_AT,
  lampWalk,
  leanAt,
  loopAt,
  OAK_AT,
  OAK_NOW,
  OAK_WORD,
  ownLamps,
  phraseOf,
  STROKES,
} from './rules/duets';
export { onFoundingPath } from './systems/economy/start';
export { bridgeAt, bridgeLong, bridgeTile, longestBridge, type BridgeRun } from './rules/bridgeRun';
export { alongOf, asideOf, lampRow, type LampPiece, type LampRow } from './rules/lampRow';
export { coldHomes, hungryHomes } from './systems/hand/rules/pass-closed';
export { isMet, undertake } from './systems/hand/season';
export { larderDays } from './systems/hand/rules/nothing-bought-in';
export { vacantHomes } from './systems/residents/places';
// The winter stores, for the autoplayer and the tuner.
export { larder, woodpile } from './systems/seasons/stores';
// The evening round's shared helpers and views.
export {
  byPlaceId,
  cleanName,
  emptyEveningsSlices,
  EVENINGS_NEED,
  eveningsNeed,
  shownName,
} from './state/evenings';
export {
  eveningView,
  footfallView,
  gapsView,
  gapView,
  placesView,
  placeView,
  streetViews,
} from './view/evenings';
export { eveningMood, shareWord } from './view/words';
// The cross-track APIs, read-only, for the autoplayer's advisors, the bench and the audit.
export { findGap } from './systems/gaps/api';
export { sellsTreats, treatsOnShelf } from './systems/market/round';
export { pathFor, type PathMode } from './systems/movement/paths';
export { placeById, placeDraw, placesNear, placeServes } from './systems/places/api';
export { invalidatePlaces, placeIndex } from './systems/places/index';
export { bumpPlaceInputs, setPlaceVerify } from './systems/places/inputs';
export { streetTiles } from './systems/places/streets';
export { townReachesDoor } from './state/reach';
// Masters and the Town Book. The cross-track APIs (read-only outside their owners), the
// views, and the slices' helpers, for the client, the autoplayer's advisors, the bench and the audit.
export { craftDays, emptyMastersSlices, pieceSupply, residentIsMaster } from './state/masters';
export { atLevel, coverageAt, storageOf } from './state/zones';
export { callingsCount, hasCalling } from './systems/callings/api';
export {
  joinWords,
  levelGains,
  specializedClimb,
  specializedDay,
  specializedMaxLevel,
  specializedName,
  STALL_CUSTOMERS,
} from './systems/levels/specialized';
export { isMaster, masterOf, mastersCount, mastersMade } from './systems/masters/api';
export { maxReach, specializedReach } from './systems/specialized/api';
export {
  candleHomes,
  decorLit,
  decorLitTonight,
  lampSeasons,
  pieceRests,
  supplyGapAchievable,
  supplyGapClosable,
  supplyOf,
} from './systems/supplies/api';
export {
  customToday,
  pagesFound,
  pagesTogether,
  placeSpecialty,
  specialtiesOnRound,
} from './systems/townbook/api';
export { dayPlaceFits } from './systems/townbook/close';
export { placeResting, placeSupplies, suppliesView } from './view/supplies';
export { recordThread } from './systems/threads/api';
export { threadView } from './view/threads';
export { townBookView } from './view/townBook';
export { findSkatingSpots, skatingSpots } from './systems/seasons/place';
// Guests at the inn, for the bench and the interface (docs/build/i4-wave-notes.md, Rulings 37 to 39).
export { bandTonight, performanceAt, showTonight } from './systems/tourism/api';
export { arrivalsToday } from './systems/tourism/arrivals';
export { guestsAt, guestsOpen, innsStanding, roomsStanding } from './systems/tourism/inns';
export { planGuests } from './systems/tourism/plan';
export { GUEST_ID_BASE, GUEST_ID_SPAN, guestsEditionLine, tourismView } from './view/tourism';
// Two at the table (docs/spec/23-two-at-the-table.md).
export { roll, rollBits, rollOrder } from './rng/roll';
export { emptyTableSlices } from './state/table';
export { bend, placeEffect, townEffect } from './systems/effects/api';
export { remember } from './systems/keepsakes/api';
export { COSTLY_COMMANDS, memoriesAtStake, type MemoriesAtStake } from './systems/keepsakes/stake';
export { askSources } from './systems/table/asks';
export { hasOpened, openedOn } from './systems/table/features';
export { alone, otherHand, otherSeat } from './systems/table/standIn';
export { meetingView } from './view/meeting';
export { duetsView, handView, riddleView, tableView, walkView, wildsView } from './view/table';
export { walkArrives, walkerSince, walkStep } from './systems/walk/pace';
export { hourOfTurn, tickOfTurn, WILD_HOUR } from './systems/wilds/hours';
