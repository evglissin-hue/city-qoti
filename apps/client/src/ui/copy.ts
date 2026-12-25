// Player-facing strings for the title screen and chrome, in one place. Warm, dry, US spelling.

export const copy = {
  title: {
    name: 'City',
    nameAccent: 'Qoti',
    tagline: 'Two players, one valley, no rush.',
    welcome: [
      'The river has been waiting for company.',
      'Bring a friend. Bring a shovel. Mostly the friend.',
      'Somewhere out there, a cottage is waiting to be slightly crooked.',
    ],
    invited: 'Someone saved you a seat in their valley.',
    join: 'Join the valley',
    newOnline: 'New valley for two',
    newSolo: 'A quiet solo valley',
    options: 'Valley options',
    townName: 'Town name',
    townPlaceholder: 'Qoti',
    you: 'You',
    yourName: 'Your name',
    yourNamePlaceholder: 'What should the valley call you?',
    yourColor: 'Your color',
    more: 'More',
    seed: 'Seed',
    seedPlaceholder: 'Leave empty for a surprise',
    // Playtest item 13: arriving from the chapter card.
    freshNote:
      "Every valley is new land. Here is a fresh seed; keep it, or type a friend's to found the very same valley.",
    seedTag: (seed: string) => `seed ${seed}`,
    continue: 'Pick up where you left off',
    // Playtest round six: tidying the list.
    forget: 'Remove',
    forgetTitle: (name: string) => `Remove ${name} from this list`,
    forgetSolo: (name: string) => `Delete ${name} for good? Solo valleys live only on this device.`,
    forgetOnline: (name: string) =>
      `Take ${name} off this list? It stays on the relay, so your partner keeps it, but this device forgets the way in.`,
    forgetYes: 'Remove it',
    forgetNo: 'Keep it',
    // Valleys founded under the old rules.
    oldValley: 'Founded under the old rules. It cannot be opened in this version.',
    saveItsFile: 'Save its file',
    solo: 'Solo',
    online: 'For two',
    relayDown: 'Could not reach the relay. Is the dev server running?',
    openFile: 'Open a valley file',
    importedIn: 'in',
    importedResidents: (n: number) => (n === 1 ? '1 resident' : `${n} residents`),
    creative: 'Creative valley',
    creativeHint: 'no residents, no costs',
    creativeTag: 'Creative',
    economy: 'Economy',
    economyOptions: [
      ['gentle', 'Gentle', 'Forgiving books and patient builders.'],
      ['standard', 'Standard', 'The valley as it was meant to be.'],
      ['thoughtful', 'Thoughtful', 'Every plank is spoken for.'],
    ],
    // The threat dial.
    threat: 'Threats',
    // The menu before the form.
    newOnlineSub: 'Found a town, then send a friend the link.',
    newSoloSub: 'Just you, the river, and nobody to rush you.',
    modeLabel: 'Who is coming',
    foundIn: (town: string, valley: string) => `Found ${town} in ${valley}`,
    thenInvite: 'then invite a friend',
    back: 'Back',
    joinKicker: 'An invitation',
    arriveAs: (name: string) => `You will arrive as ${name}.`,
    arriveUnnamed: 'Add a name, so your partner knows who just walked in.',
    change: 'Change',
    changeDone: 'Done',
    continueGo: 'Continue',
    played: (when: string) => `Played ${when}`,
    yearTag: (year: number) => `year ${year}`,
    otherValleys: (n: number) => `Other valleys (${n})`,
    valleysHeading: 'Your valleys',
    importedHeading: 'A valley from a file',
    importedHint: 'Open it for two, or keep it all to yourself.',
    joinWithLink: 'Join with a link',
    pasteLabel: 'Paste the invite link',
    pastePlaceholder: 'The link your friend sent',
    pasteGo: 'Look it up',
    pasteBad:
      'That does not look like an invite link. Paste the whole thing, from the https to the very end.',
    quietRow: 'More ways in',
    threatOptions: [
      ['peaceful', 'Peaceful', 'No raids at all. Wolves only howl.'],
      ['standard', 'Standard', 'The odd band of bandits, telegraphed days ahead.'],
      ['fierce', 'Fierce', 'Bolder bands, sooner. The Watch will earn its supper.'],
    ],
  },
  settings: {
    // Playtest item 13: the seed, shareable.
    seedLine: (seed: string) => `Valley seed: ${seed}. Share it and a friend can found the very same valley.`,
    copySeed: 'Copy the seed',
    copiedSeed: 'Copied',
    open: 'Settings',
    heading: 'Settings',
    quality: 'Picture quality',
    qualityLow: 'Gentle on the laptop',
    qualityMedium: 'Balanced',
    qualityHigh: 'Every leaf',
    qualityUltra: 'Spare no candles',
    ink: 'Ink lines',
    inkNone: 'Paint only',
    inkLight: 'A light hand',
    inkFull: 'As drawn',
    uiScale: 'Interface size',
    reducedMotion: 'Calm motion',
    reducedMotionHint: 'Fewer wiggles and slides',
    teaBreak: 'Tea break',
    teaBreakHint:
      'After a minute and a half of quiet the camera wanders the valley. Any touch brings it back.',
    // Frame times from ordinary play, for the builders (app/frameSampler.ts).
    shareFrameTimes: 'Share frame times',
    shareFrameTimesHint:
      'Now and then, how smoothly the valley drew on this laptop goes to the builders with the valley. Nothing else.',
    // The evening.
    editionInFeed: 'Evening edition in the feed',
    editionInFeedHint: 'A line in the left feed at 21:00 instead of a card. The rest is in its hover.',
    eveningLingers: 'A lingering evening',
    eveningLingersHint:
      'Dusk runs at half speed from 17:00 to 21:00, so you can watch the round. Both of you feel it.',
    // The solo voice: a solo valley has one founder, and nobody else to feel it.
    eveningLingersHintSolo: 'Dusk runs at half speed from 17:00 to 21:00, so you can watch the round.',
    dials: "The valley's dials",
    dialsHint:
      'Either of you can turn these any time. Your partner hears about it, and the Chronicle notes it.',
    dialsHintSolo: 'Turn these any time. The Chronicle notes it, and nobody else needs telling.',
    keepCopy: 'Keep a copy',
    keepCopyHint: 'A .qoti file of this valley, for safekeeping or another laptop.',
    saveCopy: 'Save a valley file',
    // Moving a solo valley online.
    together: 'Play together',
    togetherHint:
      'Move this valley online and invite someone to share it. Everything comes along: every lantern, every loaf, every opinion about the well.',
    moveOnline: 'Open it for two',
    moveSure: (town: string) =>
      `Move ${town} online? From now on it lives on the relay, and you get an invite link for your partner.`,
    moveYes: 'Move it online',
    moveNo: 'Not yet',
    moving: 'Packing up the valley...',
    moveFailed: 'The valley could not reach the relay. Nothing has moved; try again in a moment.',
    // sound.
    sound: 'Sound',
    soundHint: 'Every note is made on the spot by your browser. No two evenings sound quite alike.',
    master: 'Everything',
    music: 'Music',
    ambience: 'The valley',
    effects: 'Clicks and chimes',
    mute: 'Hush',
    muteHint: 'All quiet, for the library or the late shift',
    done: 'Done',
  },
  invite: {
    heading: 'Invite your partner',
    body: 'Send them this link. It opens the second seat of this valley, so keep it between the two of you.',
    copy: 'Copy link',
    copied: 'Copied. Off you go.',
    done: 'Done',
    missing:
      'The invite link lives on the device that created this valley. Ask your partner to send it again.',
    fine: 'Fine',
  },
  emotes: {
    open: 'Emote',
    hint: 'V opens the emote wheel',
    list: [
      ['wave', '\u{1F44B}', 'Wave'],
      ['heart', '\u{2764}\u{FE0F}', 'Heart'],
      ['laugh', '\u{1F604}', 'Laugh'],
      ['thumbs', '\u{1F44D}', 'Nice'],
      ['tea', '\u{1F375}', 'Tea break'],
      ['sparkle', '\u{2728}', 'Lovely'],
      ['sleepy', '\u{1F634}', 'Sleepy'],
      ['think', '\u{1F914}', 'Hmm'],
    ],
  },
  pingMenu: {
    look: 'Look here',
    help: 'Help',
    build: 'Build here',
    note: 'Leave a note',
  },
  // A note to the builders (F8, or the menu): one line, sent with a picture of the view.
  builderNote: {
    menu: 'A note to the builders',
    title: 'A note to the builders',
    hint: 'One line. They will see what you see now, from where you stand.',
    placeholder: 'The mill sails spin backwards, and I mind',
    send: 'Send',
    sending: 'Sending',
    cancel: 'Never mind',
    sent: 'Sent. The builders will read it with the view as you saw it.',
    keptSolo: 'Noted, and kept with this valley on this laptop.',
    failed: 'The note would not go. Try again in a moment.',
  },
  // The menu button's hover. A solo valley's menu has no partner in it.
  menu: {
    title: 'Menu: your partner, settings, help, leave',
    titleSolo: 'Menu: settings, help, leave',
  },
  presence: {
    partner: 'Your partner',
    goToPartner: 'Go to partner',
    goToPartnerHint: 'Glide over to wherever your partner is pottering',
    /** What a cursor's label says of somebody at the card table (ui/hand). */
    atCards: 'at the card table',
  },
  help: {
    heading: 'How the valley works',
    footer: 'Press ? any time to bring this back.',
    rows: [
      ['Two fingers, or middle-drag', 'Move across the valley (WASD too)'],
      ['Pinch, or the wheel', 'Zoom'],
      ['Right-drag', 'Turn the view with a mouse'],
      ['Shift + two fingers', 'Turn the view on a trackpad (Q and E too)'],
      ['F and G', 'Tilt the view: up over the roofs, or down to the street'],
      ['Tab', 'Swap between Hearth and Ledger'],
      ['Space', 'Pause or resume time'],
      ['1, 2, 3', 'Set your preferred speed'],
      ['F8', 'Send the builders a note with a picture of the view'],
      ['Esc or right-click', 'Put the tool down and go back to looking'],
      ['Ctrl + Z', 'Undo your last change'],
      ['B, C, J, O', 'Pattern Book, Chronicle, Wishes, Letters'],
      ['M, P, L, N', 'Balances, Purse, Businesses, the Notebook'],
      ['H', 'The Charter board'],
      ['K', 'The townsfolk'],
      ['T', 'Take up the card on the table, and again to turn it over'],
      ['V', 'Emote wheel'],
      ['Y', 'Go out for the evening walk, and home again'],
      ['E, arrows', 'On the walk: notice what you are looking at, turn your head'],
      ['1 to 4, arrows, Enter', 'At the card table: lift a card, keep it'],
      ['?', 'This card'],
    ],
  },
} as const;

/** A welcome line that stays put for the whole visit. */
export function welcomeLine(seed = Math.random()): string {
  const lines = copy.title.welcome;
  return lines[Math.floor(seed * lines.length) % lines.length]!;
}
