// I0 contract (docs/spec/20-architecture.md). Additive changes only during parallel waves:
// add a new command in its own commit so merges stay trivial. Write each command on one line where
// it fits; the sender test (test/every-command-has-a-sender.test.ts) reads this union.
import type { DistrictPolicyId } from '@qoti/content';
import type { EntityId, Lens, RoadKind, Rot4, SeatId, Speed, TreeSpecies } from './ids';
import type { ValleySettings } from './settings';
import type { PlacePriority } from './evenings';
import type { FestivalSite } from './seasons';
import type { PlanItem, RequestAsk } from './village';
import type { CarrierRule, GoodFamily, SeasonPlanInput } from './zones';
import type { TurnOutKind } from './onevalley';
import type { RiddleAnswer } from './riddle';
import type { TableLane } from './table';

export type Command =
  /** Max 256 tiles. */
  | { t: 'road.paint'; kind: RoadKind; tiles: [number, number][] }
  | { t: 'road.remove'; tiles: [number, number][] }
  /** x, z = footprint min corner. */
  | { t: 'build.place'; def: string; x: number; z: number; rot: Rot4 }
  | { t: 'build.remove'; ids: EntityId[] }
  /** Fixed point position (1 tile = 256), rotation 0 to 63. */
  | { t: 'decor.place'; def: string; fx: number; fz: number; rot: number }
  /**
   * Linear decor, fixed point. With `pieces` the run is exactly those pieces (point or linear
   * decor, mixed defs), placed all or nothing as one command; `def` is the first piece's def and
   * `from`/`to` describe the gesture.
   */
  | {
      t: 'decor.placeRun';
      def: string;
      from: [number, number];
      to: [number, number];
      pieces?: { def: string; fx: number; fz: number; rot: number }[];
    }
  | { t: 'decor.remove'; ids: EntityId[] }
  | { t: 'tree.plant'; species: TreeSpecies; x: number; z: number }
  | { t: 'tree.remove'; tiles: [number, number][] }
  /** Max 200 chars. */
  | { t: 'note.pin'; x: number; z: number; text: string }
  | { t: 'note.remove'; id: EntityId }
  | { t: 'time.setSpeed'; speed: Speed }
  | { t: 'seat.setProfile'; name: string; color: number; lens: Lens }
  | { t: 'valley.setSettings'; settings: Partial<ValleySettings> }
  /** sys.* commands come only from the room; the room drops any client-sent sys.*. */
  | { t: 'sys.seatJoined'; seat: SeatId }
  | { t: 'sys.seatLeft'; seat: SeatId }
  /** Paint and details (docs/spec/10-world-and-building.md, Customization phase 1). Marks the building handmade. */
  | { t: 'build.customize'; id: EntityId; custom: BuildingCustom }
  /** Raise a construction site to the front of the queue (or lower it back). */
  | { t: 'build.setPriority'; id: EntityId; priority: boolean }
  | { t: 'build.setPaused'; id: EntityId; paused: boolean }
  /** Paint wheat field tiles for a farmhouse (within its range, fertility 40+). Max 256 tiles. */
  | { t: 'field.paint'; farm: EntityId; tiles: [number, number][] }
  | { t: 'field.remove'; tiles: [number, number][] }
  // I2. docs/spec/20-architecture.md, "I2 contracts".
  /** Paint a zone (content zone id) on tiles. Max 256 tiles. Roads, water and buildings are skipped. */
  | { t: 'zone.paint'; zone: string; tiles: [number, number][] }
  /** Unzone tiles; lots on them go, grown buildings stay. Max 256 tiles. */
  | { t: 'zone.clear'; tiles: [number, number][] }
  /** Wage level, 80 to 120 percent. */
  | { t: 'ledger.setWageLevel'; percent: number }
  /** Income tax, 0 to 20 percent. */
  | { t: 'ledger.setTaxRate'; percent: number }
  /** Price cap in pennies (0 = none) and subsidy in percent (0 to 50) for a food. */
  | { t: 'ledger.setPriceCap'; good: string; cap: number; subsidy: number }
  /** Borrow coins from the County Bank, up to the credit limit. */
  | { t: 'loan.take'; coins: number }
  /** Repay coins on a loan (more than the balance repays it). */
  | { t: 'loan.repay'; id: EntityId; coins: number }
  /** Propose a plan: up to MAX_PLAN_ITEMS commands, drawn as ghosts until approved. */
  | { t: 'plan.add'; name: string; items: PlanItem[] }
  /** Discard a plan (either seat). */
  | { t: 'plan.remove'; id: EntityId }
  /** Approve a plan: its commands run in order where still valid and affordable. */
  | { t: 'plan.approve'; id: EntityId }
  | { t: 'plan.comment'; id: EntityId; text: string }
  /** The sending seat has looked at the plan. */
  | { t: 'plan.seen'; id: EntityId }
  /** Tweak an open plan: new items (and optionally a new name); the partner sees it afresh. */
  | { t: 'plan.edit'; id: EntityId; items: PlanItem[]; name?: string }
  | { t: 'request.add'; ask: RequestAsk }
  /** Close a request by hand (goods and charm requests also close themselves when met). */
  | { t: 'request.resolve'; id: EntityId; status: 'done' | 'withdrawn' }
  /** Claim the rank once every Charter goal is met. */
  | { t: 'charter.claim' }
  /** Raise or lower land by one level. Max TERRAFORM_MAX_TILES tiles, costs per tile. */
  | { t: 'terrain.raise'; tiles: [number, number][] }
  | { t: 'terrain.lower'; tiles: [number, number][] }
  /** Pin a business's trade (content trade id), or null to let it choose again (13-ledger.md, Choosing a trade). */
  | { t: 'build.pinRecipe'; id: EntityId; trade: string | null }
  // I3. docs/spec/20-architecture.md, "I3 contracts". Owners in each handler's header.
  /** Plan this season's festival: site, menu as [good id, qty] (up to 4), twist and music. */
  | {
      t: 'festival.plan';
      site: FestivalSite | null;
      menu: [good: string, qty: number][];
      twist?: string;
      music?: 'none' | 'resident' | 'bandstand';
    }
  /** Keep a keepable festival piece as permanent decor. */
  | { t: 'festival.keepPiece'; decor: EntityId }
  | { t: 'commission.accept'; id: EntityId }
  | { t: 'commission.decline'; id: EntityId }
  /** A weekly market day (day of the season 1 to 6), or null for none. */
  | { t: 'ledger.setMarketDay'; day: number | null }
  /** Quiet hours: workshops rest in the evening, for charm and mood. */
  | { t: 'ledger.setQuietHours'; on: boolean }
  /** Dig a pond on grass tiles. Max 64 tiles. */
  | { t: 'terrain.pond'; tiles: [number, number][] }
  /** Pond tiles back to grass (the inverse of terrain.pond; never river or canal). */
  | { t: 'terrain.fill'; tiles: [number, number][] }
  /** Set out a picnic or a tea party on the three by three tiles round (x, z): today before its hour, else tomorrow. */
  | { t: 'gathering.host'; kind: 'picnic' | 'tea'; x: number; z: number }
  /** Fit a module in a slot (content module id), or null to take it off. */
  | { t: 'build.setModule'; id: EntityId; slot: string; module: string | null }
  /** Paint a run of wall pieces (palisade, stone wall) on tiles. Max 256 tiles. */
  | { t: 'wall.paint'; def: string; tiles: [number, number][] }
  | { t: 'wall.remove'; tiles: [number, number][] }
  | { t: 'gate.set'; id: EntityId; open: boolean }
  | { t: 'watch.setTarget'; size: number }
  /** Coins a day for the Watch's training and gear. */
  | { t: 'watch.setBudget'; coins: number }
  /** Up to 3 guard tiles. */
  | { t: 'watch.setPosture'; guards: [number, number][] }
  /** Ring the bell: residents go indoors and gates close. */
  | { t: 'watch.ringBell' }
  | { t: 'watch.lightLanterns' }
  /** A captured raider: offer a home or send them off. */
  | { t: 'bandit.decide'; id: EntityId; choice: 'home' | 'send' }
  /** Hide or show the first days guide for the sending seat only. */
  | { t: 'guide.setHidden'; on: boolean }
  // R1. docs/spec/20-architecture.md, "R1 contracts"; docs/spec/13-ledger.md.
  /**
   * The carrier's rule for a family, and whether it sells what is over twice the reserve. R3:
   * `places`, when given, switches whether it buys for places too (absent leaves it as it was).
   */
  | { t: 'carrier.setRule'; family: GoodFamily; rule: CarrierRule; sell: boolean; places?: boolean }
  /** The reserve for a family: days of cover (Food, Fuel, Wares, Treats) or units (Materials). */
  | { t: 'carrier.setReserve'; family: GoodFamily; reserve: number }
  /** Most coins a day the carrier may spend on imports. */
  | { t: 'carrier.setBudget'; coins: number }
  /** Answer the season card's questions; answers keep until changed. */
  | { t: 'season.setPlan'; plan: SeasonPlanInput }
  /** Pick up a decor piece and set it down elsewhere, keeping its identity (12-hearth.md, Move). */
  | { t: 'decor.move'; id: EntityId; fx: number; fz: number; rot: number }
  /** Move a hand-placed building: the builders take it down and raise it again for a third of its work. */
  | { t: 'build.move'; id: EntityId; x: number; z: number; rot: Rot4 }
  // R2. docs/spec/20-architecture.md, "R2 contracts"; docs/spec/19-evenings.md.
  /** Mark road tiles an evening street (closed to carts 17:00 to 21:00), or clear them. Max 256 tiles. */
  | { t: 'road.setEvening'; tiles: [number, number][]; on: boolean }
  /** Rename a street (state.streets id); an empty name brings back the generated one. */
  | { t: 'road.rename'; id: EntityId; name: string }
  /** Rename a place (its PlaceId); an empty name brings back the generated one. */
  | { t: 'place.rename'; id: string; name: string }
  // R3. docs/spec/20-architecture.md, "R3 contracts"; docs/spec/19-evenings.md, Supplies.
  /** Keep a place first, take it as it comes, or let it rest, when supplies are short (its PlaceId). */
  | { t: 'place.setPriority'; id: string; priority: PlacePriority }
  // P7. docs/build/cycle-p7-voice-and-village.md; P7I writes the handlers (cycle-p7i-projects.md).
  /** Starts a Village project: its site placed as its building (x, z = footprint min corner). */
  | { t: 'project.start'; def: string; x: number; z: number; rot: Rot4 }
  /** Calls a work day on the project under way, for the next day. */
  | { t: 'project.workDay' }
  /** Cancels the project under way; what was delivered goes back to the stores. */
  | { t: 'project.cancel' }
  // P12. docs/build/cycle-p12-one-valley.md, Turn-out days.
  /** Calls the town out against a forecast flood, early frost or raid: once a season, either seat. */
  | { t: 'turnOut.call'; kind: TurnOutKind }
  // P12. docs/build/cycle-p12-one-valley.md, The trade page.
  /**
   * Puts a good first (`on`), or takes it off the list: goods put first leave before the rest when
   * the room out runs short (two at Village rank, three from Town). Either seat.
   */
  | { t: 'carrier.setFirst'; good: string; on: boolean }
  // I4. docs/build/i4-wave-notes.md, Rulings 26 to 31: districts, from Town rank, either seat.
  /**
   * Paints tiles into district `id`: an id on the list, or the next free id (up to the content max),
   * which makes a new district; id 0 takes the tiles out of every district.
   */
  | { t: 'district.paint'; id: number; tiles: [number, number][] }
  /** Sets a district's policy, or clears it with null. */
  | { t: 'district.setPolicy'; id: number; policy: DistrictPolicyId | null }
  /** Sets a district's style, or clears it with null; `restyle` asks the builders to restyle what stands. */
  | { t: 'district.setStyle'; id: number; style: string | null; restyle?: boolean }
  /** Names a district; '' brings back the generated name. */
  | { t: 'district.rename'; id: number; name: string }
  /** Removes a district: its tiles leave it and its row goes. */
  | { t: 'district.remove'; id: number }
  // I4. Rulings 32 to 34: trade contracts, either seat.
  /** Takes on an offered contract. */
  | { t: 'agreement.accept'; id: number }
  /** Declines an offered contract. */
  | { t: 'agreement.decline'; id: number }
  /**
   * Takes an answer back (the undo stack's way back from accept and decline): a declined offer, or
   * an accepted one nothing has been sent on, returns to 'offered' while the offer's wait has not
   * run out; otherwise NOT_FOUND.
   */
  | { t: 'agreement.reopen'; id: number }
  // Two at the table. docs/spec/23-two-at-the-table.md; either seat, unless a line says whose.
  /**
   * Puts the open line of a lane away for `TABLE.asideDays` and deals the next ("not tonight"). `key`
   * names the line meant: the morning after a walk a lane may hold several, and two seats that fold the
   * same corner at once must not put away two. Absent, it is the lane's first open one.
   */
  | { t: 'table.setAside'; lane: TableLane; key?: string }
  /** Puts down a point of the evening's way (the first begins it); the sim finds the way between them. */
  | { t: 'walk.point'; x: number; z: number }
  /** Takes back the last point put down (the last one takes the way up). */
  | { t: 'walk.unpoint' }
  /** Lays the usual way: the last walk's, or the round's busiest streets. */
  | { t: 'walk.usual' }
  /** Sets off along the way, with whoever has joined. */
  | { t: 'walk.setOff' }
  /** Comes along: before it sets off, or on the way. */
  | { t: 'walk.join' }
  /** Goes home (the walk ends with its last walker). */
  | { t: 'walk.leave' }
  /** Notices a sight on the way under way: its kind and tile, as `sightsAlong` gives them. */
  | { t: 'walk.notice'; kind: string; tile: number }
  /** Picks up a clue of the sending seat's half. */
  | { t: 'riddle.find'; clue: number }
  /** Crosses somebody out on the board in the sending seat's pencil, or rubs the cross out. */
  | { t: 'riddle.cross'; who: EntityId; on: boolean }
  /** Asks somebody whether it was them: once a day for the pair. */
  | { t: 'riddle.name'; who: EntityId }
  /** Lays the sending seat's hand on an answer, or lifts it with null; two hands on one settle it. */
  | { t: 'riddle.settle'; answer: RiddleAnswer | null }
  /** Lays the sending seat's hand on a side, or lifts it with null; two hands on one side seal it. */
  | { t: 'meeting.hand'; side: 0 | 1 | null }
  /** Keeps a card from the sending seat's hand in the draft; both kept, the rest pass across. */
  | { t: 'hand.keep'; card: string }
  /** Lays one of the three kept face down; both laid, they are turned over together. */
  | { t: 'hand.lay'; card: string }
  /** Asks the resident with the most hearts to the empty chair, rather than wait for whoever's it is. */
  | { t: 'hand.sit' }
  /** Gives toward an undertaking from its card: coins for the strongbox, food for the neighbors. */
  | { t: 'hand.give'; card: string; n: number }
  /** Takes a rope of something that takes two; `helper` asks a resident to take the other. */
  | { t: 'duet.begin'; act: string; helper?: boolean }
  /** Takes the other rope. */
  | { t: 'duet.join' }
  /**
   * What the sending seat's hand did (a heave, a lamp, a note: the act says what `n` is). `at` is the count
   * its own screen stood at, so the beat is judged by what the player saw and not by the length of the wire.
   */
  | { t: 'duet.act'; n: number; at?: number }
  /** Lets go. */
  | { t: 'duet.stop' };

/**
 * Customization fields (all optional; null clears a field back to the kit default). Swatch values
 * are palette token names from packages/art (for example 'rose', 'slate', 'teal').
 */
export interface BuildingCustom {
  wall?: string | null;
  roof?: string | null;
  /** 'tile' | 'slate' | 'thatch' | 'shingle'. */
  roofMaterial?: string | null;
  accent?: string | null;
  windowBoxes?: boolean | null;
  /** Flower color for window boxes: 'geranium' | 'rose' | 'cream' | 'cornflower' | 'buttercup' | 'mixed'. */
  windowFlowers?: string | null;
  shutters?: boolean | null;
  chimney?: boolean | null;
  /** Shop sign text, max 24 chars. */
  sign?: string | null;
  /**
   * A home's seasonal dressing (homes only). Absent is the household's own whim; 'plain' is
   * nothing seasonal, 'door' this season's doorstep set always, 'front' the doorstep and the eaves.
   */
  dressing?: 'plain' | 'door' | 'front' | null;
  /** The bandstand's program (the bandstand only). Absent plays airs; 'rest' keeps the band home. */
  tune?: 'airs' | 'reels' | 'waltzes' | 'rest' | null;
}

export type CommandType = Command['t'];

/** seq: per-seat counter, echoed in command.rejected. */
export interface SeatedCommand {
  seat: SeatId;
  seq: number;
  cmd: Command;
}

export interface Turn {
  t: number;
  cmds: SeatedCommand[];
}

export type RejectReason =
  | 'OUT_OF_BOUNDS'
  | 'LOCKED_PARCEL'
  | 'WATER'
  | 'OCCUPIED'
  | 'TOO_STEEP'
  | 'NEEDS_DEPOSIT'
  | 'NEEDS_WATER_EDGE'
  | 'NEEDS_FERTILITY'
  | 'CANNOT_AFFORD'
  | 'NOT_FOUND'
  | 'NOT_ALLOWED'
  | 'TOGETHER_ONLY'
  | 'TOO_MANY'
  | 'INVALID'
  /** Lean times: no new construction while the treasury is below zero. */
  | 'LEAN_TIMES'
  /** The piece is not unlocked yet (Pattern Book). */
  | 'LOCKED'
  /** Field tile too far from its farmhouse. */
  | 'OUT_OF_RANGE'
  /** Undo target changed since the command it inverts. */
  | 'CHANGED'
  /** Over the County Bank's credit limit. */
  | 'CREDIT_LIMIT'
  /** The Charter's goals are not all met yet. */
  | 'NOT_READY'
  /** A wall run would close residents' homes off from the roads. */
  | 'WOULD_ENCLOSE'
  /** The river is frozen (the dock, a pond on ice). */
  | 'FROZEN'
  /** There is no raid on (the bell's raid-only uses, bandit.decide). */
  | 'NO_RAID'
  // Playtest round three
  /** Nobody from the town can walk to the door: cut off by a cliff or water. */
  | 'CUT_OFF'
  // P1 (playtest)
  /** A standard valley's town hall stays: its builders raise everything else. */
  | 'HALL_STAYS'
  /** Too late for this: a festival cannot be planned once its evening has begun. */
  | 'TOO_LATE'
  // The site rules of specialized buildings (10-world-and-building.md, From the redesign).
  /** Forester's Lodge: too few mature trees within reach. */
  | 'NEEDS_WOODS'
  /** Sawmill and River Dock: the door must be on the river's edge. */
  | 'NEEDS_RIVER'
  /** Windmill: another building stands too close. */
  | 'NEEDS_OPEN_GROUND'
  /** Granary, Storehouse, Market Stall, Market Square, Cart Shed: no road (of the right kind) at the door. */
  | 'NEEDS_ROAD'
  /** Trading Post: too far from the valley road. */
  | 'NEEDS_VALLEY_ROAD'
  // Gatherings
  /** One of that kind is already set out or under way. */
  | 'ALREADY_SET'
  /** One of that kind was already held that day. */
  | 'HELD_TODAY'
  /** Winter: nobody picnics in the snow (the day it would be held is a winter day). */
  | 'TOO_COLD'
  /** The stores cannot spare what it takes (food never below a day's eating for the town). */
  | 'LARDER_SHORT'
  // Turn-out days
  /** The season's one turn-out has been called already. */
  | 'SEASON_SPENT'
  /** A turn-out would spare nothing: no building on the floodplain, no standing crop, no store, or no hands. */
  | 'NOTHING_TO_SPARE'
  // The Age of Steam's works
  /** Steam mill: no windmill or sawmill near enough to drive. */
  | 'NEEDS_MILL'
  // Two at the table
  /** Not at this hour or on this day: a walk by daylight, a petition not yet heard, a clue not yet there. */
  | 'NOT_YET'
  /** The seat has done its share: three sights noticed, a card already chosen this round. */
  | 'HAD_YOURS'
  /** Somebody was asked today already. */
  | 'ASKED_TODAY'
  /** No way can be walked between the points. */
  | 'NO_WAY'
  /** One more point would make the way longer than an evening. */
  | 'TOO_FAR'
  /** A storm is over the valley, or raiders are in it: nobody goes out for the pleasure of it. */
  | 'NOT_TONIGHT';
