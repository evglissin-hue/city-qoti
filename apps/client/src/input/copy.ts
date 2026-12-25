// Player-facing strings from the input tools, in one place (warm and dry, no em dashes).
export const INPUT_COPY = {
  removeTitle: (owner: string, thing: string) => `${owner} placed this ${thing} by hand.`,
  removeBuildingTitle: (owner: string, thing: string) =>
    `${owner} built this ${thing} and dressed it up by hand.`,
  removeBody: 'Remove it anyway? They will get a note saying so.',
  removeReason: 'Why? (optional, they will see this)',
  removeOk: 'Remove it',
  removeCancel: 'Keep it',
  removeNote: (me: string, thing: string, reason: string) =>
    reason ? `${me} removed your ${thing}: ${reason}` : `${me} removed your ${thing}. Nothing personal.`,
  // T1: moving the partner's handmade work asks first, as removing it does.
  moveTitle: (owner: string, thing: string) => `Move ${owner}'s ${thing}?`,
  moveBuildingTitle: (owner: string, thing: string) => `Move the ${thing} ${owner} built?`,
  moveBody: 'They placed it by hand. Say why, if you like, and a note will be left where it stood.',
  moveOk: 'Move it',
  moveCancel: 'Leave it',
  moveNote: (me: string, thing: string, reason: string) =>
    `${me} moved your ${thing}${reason ? `: ${reason}` : '.'}`,
  moveHint: 'Click a piece, then where it goes. R turns, Esc puts it back',
  partner: 'Your partner',
  someone: 'Someone',
  piece: 'piece',
  // The evening street brush.
  eveningTool: 'Keep a road for strolling of an evening. Drag to mark, Shift+drag to give it back',
  eveningHint: 'Drag along a road to keep it for strolling. Shift+drag gives it back to the carts.',
  eveningNoRoad: 'No road here to keep for strolling.',
  eveningOff: 'Open to carts again, evenings included.',
  eveningOn: (waits: string[]) =>
    waits.length === 0
      ? 'Kept for strolling from 17:00 to 21:00. Carts go the long way round.'
      : `Kept for strolling from 17:00 to 21:00. ${
          waits.length === 1
            ? `The ${waits[0]} takes no deliveries till 21:00.`
            : `The ${waits[0]} and ${waits.length - 1} more take no deliveries till 21:00.`
        }`,
  eveningSame: (unmark: boolean) =>
    unmark ? 'Nothing here was kept for strolling.' : 'Already kept for strolling.',
  // The district brush.
  districtTool: 'Draw the town into districts. Drag to paint, Shift+drag to take tiles out',
  districtAdd: (name: string) => `Drag to add to ${name}`,
  districtNew: 'Drag to draw a new district',
  districtErase: 'Drag to take tiles out of their district',
  districtDragging: (verb: 'add' | 'new' | 'erase', n: number, name: string) =>
    `${verb === 'erase' ? 'Take out' : verb === 'new' ? 'Draw' : 'Add'} ${n} ${n === 1 ? 'tile' : 'tiles'}${
      verb === 'add' ? ` to ${name}` : verb === 'new' ? ` as ${name}` : ''
    }`,
  districtSame: (verb: 'add' | 'erase', name: string) =>
    verb === 'erase' ? 'Nothing there belongs to a district.' : `That is already ${name}.`,
  districtFull: (max: number) => `The town already has ${max} districts. Remove one before drawing another.`,
  districtFullTitle: (max: number) =>
    `${max} districts is the most a town can keep straight. Remove one first.`,
  districtRename: (name: string) => `Rename ${name}`,
  roadHint: 'F flips the bend. Esc lets go.',
  streetLocked: (innovation: string) =>
    `Streets want ${innovation} first. Cut plenty of stone and the notebook will work it out.`,
  zoneLocked: 'Shops and Townhouses come with the Village Charter. The County likes its paperwork in order.',
  zoneHint: 'Drag a box to zone it. Shift+drag unzones.',
  zonePreview: (n: number, road: string) =>
    n === 0
      ? 'No road frontage here yet. Lots only grow along a lane or street.'
      : `Room for about ${n} ${n === 1 ? 'lot' : 'lots'} along the ${road}. The surveyor has the final say.`,
  /** Playtest round five: the building cursor always says how to turn it. */
  turnHint: 'R turns it; the arrow marks the door.',
  noRoadYet: 'No road at the door yet: it will want one.',
  /** Playtest round six: something new opened in the Build menu. */
  unlocked: (names: string[]) =>
    `New in the Build menu: ${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0]}.`,
  /** A piece came off the locked shelf (a feat, the Charter, a page): a quiet line in the news. */
  shelf: (names: string[]) =>
    `New on the decor shelf: ${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0]}. Somewhere nice, perhaps.`,
  /** Playtest item 5: the Earthworks tool and the building tool's pointer to it. */
  earthHint: 'Drag a box. Level matches the ground where you start; Raise and Lower move one level.',
  earthStart: (kind: 'level' | 'raise' | 'lower', height: number) =>
    kind === 'level'
      ? `Level to here (height ${height}): drag across the ground to match.`
      : `Drag a box to ${kind} it one level.`,
  earthSummary: (kind: 'level' | 'raise' | 'lower', tiles: number, coins: number | null) => {
    const verb = kind === 'level' ? 'Level' : kind === 'raise' ? 'Raise' : 'Lower';
    const what = `${verb} ${tiles} ${tiles === 1 ? 'tile' : 'tiles'}`;
    return coins === null ? what : `${what}: ${coins} coins`;
  },
  /** The pond tool and fill: what the box costs, and one plain line a refusal. */
  pondStart: (coins: number) => `Drag to dig a pond: ${coins} coins a tile`,
  pondSummary: (tiles: number, coins: number | null) =>
    coins === null ? `A pond of ${tiles} ${tiles === 1 ? 'tile' : 'tiles'}` : `${coins} coins`,
  pondWhy: {
    TOO_STEEP: 'Too high for a pond: it wants low ground',
    NEEDS_FERTILITY: 'Poor soil: a pond wants green ground',
    TOO_MANY_POND: 'A pond holds 24 tiles at most',
    FROZEN: 'The ground is frozen',
    CANNOT_AFFORD: 'Not enough coins',
    WATER: 'That is water already',
    OCCUPIED: 'Something is in the way',
    NOT_ALLOWED: 'A pond wants grass or meadow',
    LOCKED_PARCEL: 'That ground is not yours yet',
    CUT_OFF: 'Somebody would have to swim to their door',
  } as Record<string, string>,
  fillSummary: (coins: number | null) =>
    coins === null ? 'Fill in the pond' : `Fill in the pond: ${coins} ${coins === 1 ? 'coin' : 'coins'}`,
  earthWhy: (
    why: 'water' | 'occupied' | 'locked' | 'limit' | 'cliff' | 'tooMuch' | 'flat',
    kind: 'level' | 'raise' | 'lower',
  ) => {
    switch (why) {
      case 'water':
        return 'Water will not be leveled. Keep to dry land.';
      case 'occupied':
        return 'Roads and buildings stay put: level around them.';
      case 'locked':
        return 'That ground is not yours yet.';
      case 'limit':
        return kind === 'lower'
          ? 'The valley goes no lower than that.'
          : 'The valley goes no higher than that.';
      case 'cliff':
        return 'That would leave a cliff at the edge: start from a spot nearer the ground around it, or take in a wider box.';
      case 'tooMuch':
        return 'That is a lot of digging for one go. A smaller box would do.';
      case 'flat':
        return 'Already flat. The spirit level is quietly pleased.';
    }
  },
  earthSteep: (coins: number | null) =>
    coins === null
      ? 'Earthworks (Ledger) can level it, and it is free in a sandbox.'
      : `Earthworks (Ledger) can level it for about ${coins} coins.`,
  sketched: (n: number) =>
    n === 1 ? 'Sketched. One idea on the table.' : `Sketched. ${n} ideas on the table.`,
} as const;
