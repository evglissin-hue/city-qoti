// The interface's pictograms, keyed by id: small poster paintings, two or three flat colors inside
// the pen's ink, in the same hand as the valley. A tool wears one on its cream roundel, a book on its
// cover, a panel at the head of its page. They are drawn for 20 to 30 pixels first.
//
// Each is one line of layers, back to front, split by " | ". A layer is a word and its path:
//   red M…     a painted shape: that paint inside an ink line (the paints are --paint-*)
//   ~red M…    flat paint with no line (a stripe, a cheek, a window)
//   =red M…    a stroke of paint (a tick, a ribbon)
//   +red M…    a cord of paint inked on both sides (a ring, a shackle, a snowflake)
//   line, fine an ink line, and a thinner one for detail inside a shape
//   hi         a cream light, the brush's last touch
//   sym, solid a plain sign in the text's own color (arrows, play, a tick): these take currentColor
// In a path, @cx,cy,r (or rx,ry) is a circle and #x,y,w,h,r a box, and a layer ending in ^30 is
// turned 30 degrees about the middle. Standing things share a floor at y 20.8. Where a glyph has to be
// one color, a parent with the class "one-ink" draws the lines alone (styles/pictograms.css).
import type { JSX } from 'preact';
import { GoodIcon } from './goodIcons';

/** Five petals about a point, as one path. */
const PETALS_HIGH = '@12,3.2,2 @14.9,5.3,2 @13.8,8.7,2 @10.2,8.7,2 @9.1,5.3,2';

// prettier-ignore
const DRAWN: Record<string, string> = {
  achievements: 'red M8.8 13 5.4 20.6l3.4-.4 1.9 2.4 2.6-7z | red M15.2 13l3.4 7.6-3.4-.4-1.9 2.4-2.6-7z | gold @12,9,7 | white @12,9,4.5 | ~red M12 5.9l1 2 2.2.3-1.6 1.5.4 2.2-2-1-2 1 .4-2.2-1.6-1.5 2.2-.3z',
  apprentice: 'wood #10.7,8.8,2.6,12.8,1.2 ^40 | cream #4.6,2.6,14.8,7,1.6 ^40 | fine M8.4 2.8v6.6M15.6 2.8v6.6 ^40',
  arrow: 'sym M4.5 12h14.6M13.2 5.8l6.2 6.2-6.2 6.2',
  autumn: 'coral M4.4 19.6C2.8 10 8.8 3.8 20.2 3.8c.6 11.2-5.6 17.2-15.8 15.8z | fine M8.6 15.4v-5M12 12h5.2 | line M3.4 20.8 15.4 8.6',
  baby: 'skin @14.6,10,2.6 | wood M2.8 12h18.4c0 4.6-3 7-9.2 7s-9.2-2.4-9.2-7z | rose M2.8 12C2.8 7 6 4 10.6 4c-.2 3 .3 5.6 1.5 8z | line M4.6 21.4c2.4-1.4 4.4-1.8 7.4-1.8s5 .4 7.4 1.8',
  bench: 'leaf M1.6 21.2c2.6-1.8 18.2-1.8 20.8 0z | bark #3.2,5.6,17.6,3.2 | bark #3.2,10.2,17.6,2.8 | straw #2.6,13.6,18.8,2.6 | slate #4.8,16.2,2,4.4 | slate #17.2,16.2,2,4.4',
  bell: 'bark @12,18.8,2.2 | gold M12 4.2c3.7 0 5.6 2.6 5.6 6.2 0 3.2.8 4.8 2.6 6.8H3.8c1.8-2 2.6-3.6 2.6-6.8 0-3.6 1.9-6.2 5.6-6.2z | gold @12,3.4,1.5 | hi M9 8.4c-.4 1-.5 2.2-.6 3.6',
  books: 'red #2.8,6.4,4.6,14.4,.7 | gold #7.4,3.4,4,17.4,.7 | river #11.4,7.4,3.8,13.4,.7 | leaf M15.6 7l3.7-1 3.4 13.4-3.6 1z | ~cream #3.6,9.4,3,1.6 | ~cream #8.2,7,2.4,1.6 | ~cream #12.2,10.8,2.2,1.6 | line M1.8 21h20.4',
  bow: 'red M11.2 13 6 18.8l2.8.5 1.1 2.7 2.6-7.2z | red M12.8 13l5.2 5.8-2.8.5-1.1 2.7-2.6-7.2z | red M10.6 10.2C9 6.4 5.2 4.6 3.6 6c-1.6 1.4-1 5.4.8 6.7 1.8 1.3 4.4.4 6.2-2.5z | red M13.4 10.2c1.6-3.8 5.4-5.6 7-4.2 1.6 1.4 1 5.4-.8 6.7-1.8 1.3-4.4.4-6.2-2.5z | coral @12,11.4,2.1,2.4',
  building: 'red M8.6 4.4h9.6l3.6 7.4h-9.6z | cream M12.4 11.8H20v9h-7.6z | white M3.4 20.8v-8.4l4.9-7.6 4.9 7.6v8.4z | red M8.3 2.8l6.5 9.9-1.8 1.2-4.7-7.2-4.7 7.2-1.8-1.2z | wood M6.6 20.8v-5h3.5v5z | gold #15.2,14.2,2.9,3',
  caravan: 'cream M3.2 14.4C2.6 7.2 5.8 3.8 10.6 3.8S18.6 7.2 18 14.4z | fine M7.8 4.6c-1.5 2.6-1.9 5.6-1.7 9.4M13.4 4.6c1.5 2.6 1.9 5.6 1.7 9.4 | wood M2 13.8h17l-1 3.8H3z | line M19 15.4h3 | red @6.8,18.2,3.2 | red @14.8,18.2,3.2 | ~cream @6.8,18.2,1.1 @14.8,18.2,1.1',
  cart: 'straw M3.8 9.2C4 5.4 6.8 3.4 10 3.4s6 2 6.2 5.8z | wood M15 10.6l6.4-4 1 1.6-6.4 4z | wood M2.4 8.8h15.2l-1.8 6.6H4.2z | fine M3.4 12h13.4 | cream @9.6,16.8,4.3 | fine M9.6 12.8v8M5.6 16.8h8M6.8 14l5.6 5.6M12.4 14l-5.6 5.6 | ~bark @9.6,16.8,1.4',
  charm: 'rose M10.8 20.6S2.4 15.6 2.4 9.8c0-2.9 2.1-4.8 4.5-4.8 1.8 0 3.2 1 3.9 2.6.7-1.6 2.1-2.6 3.9-2.6 2.4 0 4.5 1.9 4.5 4.8 0 5.8-8.4 10.8-8.4 10.8z | hi M5.4 9.6c0-1.1.7-1.9 1.6-2.1 | gold M19.2 1.6l1 2.7 2.7 1-2.7 1-1 2.7-1-2.7-2.7-1 2.7-1z',
  chart: 'red #5.8,12.4,4,8,.5 | gold #11,7.4,4,13,.5 | leaf #16.2,3.8,4,16.6,.5 | line M3.2 3v17.8h18.6',
  charter: 'cream M5.8 5h12.4v14.6H5.8z | cream #3.8,2.6,16.4,3.6,1.8 | fine M8.8 9.6h6.4M8.8 12.4h4.6M8.8 15.2h2.8 | red M13.8 16.6l-.9 5.4 2.9-1.5 2.9 1.5-.9-5.4z | red @15.8,15.6,3.3 | ~coral @15.8,15.6,1.4',
  check: 'sym M4.8 12.8l4.8 4.8L19.4 6.6',
  chronicle: 'cream M17.4 8.4h3.8v10.4a1.9 1.9 0 0 1-3.8 0z | white M2.8 4.4h14.6v14.4a2 2 0 0 0 2 2H4.8a2 2 0 0 1-2-2z | ~ink #5.2,6.8,9.8,2.4 | leaf #5.3,11.6,4.4,4.2 | fine M12 12.2h3M12 15h3M5.4 18.2h9.6',
  clock: 'wood @12,12,9.5 | white @12,12,6.8 | line M12 7.8v4.4l3 1.9',
  coin: 'gold @12,12,9.3 | fine @12,12,6.5 | ~cream M12 7.8l1.3 2.6 2.9.4-2.1 2 .5 2.9-2.6-1.4-2.6 1.4.5-2.9-2.1-2 2.9-.4z | hi M5.3 9.4c.7-1.8 1.9-3.1 3.6-4',
  comment: 'white M3.6 3.8h16.8A1.6 1.6 0 0 1 22 5.4v9.8a1.6 1.6 0 0 1-1.6 1.6h-7.8L7 21.2v-4.4H3.6A1.6 1.6 0 0 1 2 15.2V5.4a1.6 1.6 0 0 1 1.6-1.6z | fine M6 8.4h12M6 12h7.6',
  compass: 'gold @12,12,9.6 | white @12,12,7.1 | red M12 5.4l2.4 6.6H9.6z | night M12 18.6l2.4-6.6H9.6z',
  coverage: 'line M2.8 16.6c.4 2.6 4.4 4.6 9.2 4.6s8.8-2 9.2-4.6 | river M12 1.8c3.8 4.6 5.8 7.4 5.8 10.6a5.8 5.8 0 0 1-11.6 0c0-3.2 2-6 5.8-10.6z | hi M9 12.2c0 1.7.9 2.8 2.3 3.2',
  customize: 'coral M2.6 21.4c4.4.6 7.4-.6 8-3.4-3.8-1.4-4.6 2-8 3.4z | wood M10.9 1.8h2.2l.9 9.4h-4z ^42 | stone #9.7,10.8,4.6,3.2,.4 ^42 | coral M9.7 14h4.6c.6 2.8-.4 5.2-2.3 7.2-1.9-2-2.9-4.4-2.3-7.2z ^42',
  decor: 'leaf M4.6 13.6c-2-3 0-5.6 2.4-5.8.6-2.8 2.7-4 5-4s4.4 1.2 5 4c2.4.2 4.4 2.8 2.4 5.8z | red @7.8,9,2.1 | coral @12.2,6,2.2 | red @16.4,9.2,2.1 | ~gold @7.8,9,.8 @12.2,6,.8 @16.4,9.2,.8 | wood M4 13.2h16l-2 7.6H6z | fine M4.9 16.2h14.2',
  district: 'leaf #2.8,2.8,8.8,8.8,1 | gold #12.4,2.8,8.8,8.8,1 | coral #2.8,12.4,8.8,8.8,1 | river #12.4,12.4,8.8,8.8,1 | white M4.9 9.6V7l2.3-2.1L9.5 7v2.6z | ~moss @16.8,7.2,1.8 | hi M14.6 17q1.1-.9 2.2 0t2.2 0 | ~cream #5.2,14.8,1.6,4 | ~cream #8,14.8,1.6,4',
  dock: 'white M12.8 2.6v11h7.4c-.6-4.6-3-8.6-7.4-11z | coral M10.8 5.4v8.2H5.4c.4-3.2 2.2-6.2 5.4-8.2z | line M11.8 1.8v12.6 | wood M2.8 14h18.4c-.5 2.8-2.2 4.4-4.8 4.4H7.6c-2.6 0-4.3-1.6-4.8-4.4z | =river M2 20.8q2.5-1.8 5 0t5 0 5 0 5 0',
  down: 'sym M12 4.5v14.6M5.8 13.2l6.2 6.2 6.2-6.2',
  earthworks: 'wood #11,1,2,12.4,.9 ^34 | slate M9.2 12.4h5.6v4.8c0 2.2-1.2 3.6-2.8 4.6-1.6-1-2.8-2.4-2.8-4.6z ^34 | =bark M9.4 2.2h5.2 ^34 | bark M2 21c1.2-3.6 3.8-5.4 7-5.4s5.8 1.8 7 5.4z | hi M5.6 18.8c.8-.8 1.7-1.2 2.8-1.3',
  'emote-heart': 'red M12 21S2.6 15.4 2.6 9.2c0-3.2 2.3-5.4 5-5.4 2 0 3.7 1.1 4.4 2.9.7-1.8 2.4-2.9 4.4-2.9 2.7 0 5 2.2 5 5.4C21.4 15.4 12 21 12 21z | hi M5.9 9c0-1.3.8-2.3 1.9-2.5',
  'emote-laugh': 'gold @12,12,9.6 | line M6.6 10c.9-1.5 2.5-1.5 3.4 0M14 10c.9-1.5 2.5-1.5 3.4 0 | ~ink M6.6 12.8h10.8c0 3.7-2.3 5.9-5.4 5.9s-5.4-2.2-5.4-5.9z | ~coral M8.7 17.1c.8-1 2-1.5 3.3-1.5s2.5.5 3.3 1.5c-.9 1-2 1.6-3.3 1.6s-2.4-.6-3.3-1.6z',
  'emote-sleepy': 'gold @10.8,13.4,8.6 | line M6 13c.9 1.3 2.4 1.3 3.3 0M12.2 13c.9 1.3 2.4 1.3 3.3 0 | ~ink @10.8,17.6,1.5,1.8 | line M17.4 2.4h4.2l-4.2 5h4.2',
  'emote-sparkle': 'gold M9.6 4l2.1 6.3 6.3 2.1-6.3 2.1-2.1 6.3-2.1-6.3L1.2 12.4l6.3-2.1z | gold M18.6 1.8l1 2.7 2.7 1-2.7 1-1 2.7-1-2.7-2.7-1 2.7-1z | gold M18.4 15.2l.9 2.4 2.4.9-2.4.9-.9 2.4-.9-2.4-2.4-.9 2.4-.9z',
  'emote-tea': '+white M16.2 11.4h1.9a2.5 2.5 0 0 1 0 5h-2.3 | white M3 9.2h13.6v5.9c0 3.4-2.5 5.3-6.8 5.3S3 18.5 3 15.1z | ~leaf M4.7 11h10.2v1.7H4.7z | line M7.2 6.6c-1.2-1.4 1.2-2.4 0-4M12.2 6.6c-1.2-1.4 1.2-2.4 0-4 | line M2.2 22.2h15.4',
  'emote-think': 'gold @12,10.8,9.2 | ~ink @9.2,9.2,1.3 @15,9.2,1.3 | line M7 6.3c.8-.9 2-1.2 3-.9M14 5.5c1.2-.4 2.4 0 3 1M10.4 14.2c1.4-.7 3-.7 4.4-.1 | skin M4.8 20.6c-.7-2.7.5-4.7 2.5-4.7l4.5-1.5c1.5-.4 2.1 1.5.8 2.1l-1.8.9c1.7.4 1.7 3.1-.2 4.2-2 1.1-4.9.9-5.8-1z',
  'emote-thumbs': 'river #2.2,10.8,4.8,10.2,.8 | skin M7 11.3l3.9-4.7V3.7c0-2.4 3.7-2.3 3.7.8 0 1.7-.4 3.2-1 4.7h5.7c2.5 0 2.5 3.1.7 3.4 1.6.6 1.4 3-.3 3.3 1.2.8.8 2.7-.7 3 .6 1.2-.2 2.2-1.5 2.2h-6.4c-1.7 0-2.7-.9-4.1-.9z',
  'emote-wave': 'skin M7 13V5.9a1.5 1.5 0 0 1 3 0v4.7V3.9a1.5 1.5 0 0 1 3 0v6.5V4.8a1.5 1.5 0 0 1 3 0v6.4V7.6a1.5 1.5 0 0 1 3 0v7.2c0 4.2-2.7 6.9-6.5 6.9-3 0-4.7-1.4-6.1-4.1l-2.8-4.9c-.9-1.7 1.3-3 2.5-1.5z ^-12 | line M2.2 7.2c.3-1.9 1.2-3.3 2.6-4.3M20.6 2.6c1.2 1 1.9 2.2 2.1 3.8',
  erase: 'line M10.4 21.2h10.4 | river M8.4 7.4h11.4a1.8 1.8 0 0 1 1.8 1.8v5.6a1.8 1.8 0 0 1-1.8 1.8H8.4z ^-40 | rose M8.4 7.4v9.2H4.6a2.4 2.4 0 0 1-2.4-2.4V9.8a2.4 2.4 0 0 1 2.4-2.4z ^-40 | ~white #11,8.2,1.8,7.6 ^-40',
  exit: 'wood #2.8,2.6,11,18.4,.8 | fine M5.4 5.6h5.8v5.2H5.4zM5.4 13.4h5.8v4.8H5.4z | coral M12.6 9.8h4.2V6.6l5.8 5.4-5.8 5.4v-3.2h-4.2z',
  eye: 'white M1.4 12S5 5.2 12 5.2 22.6 12 22.6 12 19 18.8 12 18.8 1.4 12 1.4 12z | river @12,12,4.1 | ~ink @12,12,1.9 | ~white @13.5,10.5,1',
  fast: 'solid M4.6 6v12l7.6-6zM12.6 6v12l7.6-6z',
  faster: 'solid M2.4 6.8v10.4L8.8 12zM9.2 6.8v10.4l6.4-5.2zM16 6.8v10.4l6.4-5.2z',
  fence: 'white #1.8,9.6,20.4,2.7,.4 | white #1.8,14.8,20.4,2.7,.4 | white M3.6 21V7l2.1-3 2.1 3v14zM9.9 21V7L12 4l2.1 3v14zM16.2 21V7l2.1-3 2.1 3v14z | leaf M1.6 21.4c1.6-2 4.8-2.6 10.4-2.6s8.8.6 10.4 2.6z',
  festival: 'white M4.6 13.8h14.8v7H4.6z | ~red #7,14.6,2.4,5.6 | ~red #14.6,14.6,2.4,5.6 | night M10.1 20.8v-3a1.9 1.9 0 0 1 3.8 0v3z | red M12 5.6l9.8 8.6H2.2z | ~white M11.2 7.4 7.4 13.4H4.9zM12.8 7.4l3.8 6h2.5z | line M12 5.6V1.8 | gold M12 1.6l5 1.7-5 1.7z',
  field: 'line M6.2 17.4v-5M12 16.4V9M17.8 17.4v-5 | leaf M12 10.4C8.6 10.2 7 8.2 7 4.8c3.4.2 5 2.2 5 5.6zM12 10.4c3.4-.2 5-2.2 5-5.6-3.4.2-5 2.2-5 5.6z | leaf M6.2 13.6C3.8 13.4 2.6 12 2.6 9.8c2.4.2 3.6 1.6 3.6 3.8zM6.2 13.6c1.4-.1 2.4-.6 3-1.5M17.8 13.6c2.4-.2 3.6-1.6 3.6-3.8-2.4.2-3.6 1.6-3.6 3.8zM17.8 13.6c-1.4-.1-2.4-.6-3-1.5 | bark M1.6 21c.8-3.2 4.4-5 10.4-5s9.6 1.8 10.4 5z | hi M6.6 19.2c1.4-.6 3-.9 5-.9',
  fieldguide: 'white #5.4,4.6,14.6,16.6,1 | moss #3.8,2.6,15.4,16.8,1.2 | bark M5 2.6h2.4v16.8H5A1.2 1.2 0 0 1 3.8 18.2V3.8A1.2 1.2 0 0 1 5 2.6z | leaf M10.2 14.4c-.4-5.2 2.2-8 7-8.2.2 5.2-2.2 8.2-7 8.2z | fine M9.4 15.4l5.4-6',
  floodplain: 'cream M6.2 15V9.4L12 4.6l5.8 4.8V15z | red M3.4 10.6 12 3.2l8.6 7.4-1.5 1.8L12 6.3l-7.1 6.1z | river M1.6 14.8q2.6-2.2 5.2 0t5.2 0 5.2 0 5.2 0v6.2H1.6z | hi M4.2 18.4q1.9-1.4 3.8 0t3.8 0 3.8 0 3.8 0',
  flowers: `line M12 19V9M6 19v-6M18 19v-7 | red M3.2 11.6C2.8 9.2 3.2 7.4 3.7 6.4L6 8.2l2.3-1.8c.5 1 .9 2.8.5 5.2-.6 1.5-1.6 2-2.8 2s-2.2-.5-2.8-2z | night @18,10.6,2.9 | ~sky @18,10.6,1.2 | rose ${PETALS_HIGH} | gold @12,6.2,1.9 | leaf M1.6 21.2c1.4-2.8 4.8-3.8 10.4-3.8s9 1 10.4 3.8z`,
  flows: 'gold M2.2 4.8h11V1.9l8.4 5-8.4 5V9h-11z | river M21.8 15h-11v-2.9l-8.4 5 8.4 5v-2.9h11z',
  guard: 'night M12 22S4 15.6 4 9.4a8 8 0 0 1 16 0C20 15.6 12 22 12 22z | gold M12 4.8l1.5 3 3.3.5-2.4 2.3.6 3.3-3-1.6-3 1.6.6-3.3-2.4-2.3 3.3-.5z',
  habitats: 'sky @8.6,11.4,2.7,3.5 ^0 | sky @15.4,11.4,2.7,3.5 | white @12,10.2,2.8,3.7 | wood M2.4 13.2h19.2c0 4.8-3.8 7.6-9.6 7.6s-9.6-2.8-9.6-7.6z | fine M5 16l4.6 2.2M9 15l6.6 3.4M14.4 15.2l4.6 1.4M7.2 19l5.4-1.6',
  hand: 'cream M8 5.6 3.9 7.1a1.3 1.3 0 0 0-.8 1.7l3.7 10.3a1.3 1.3 0 0 0 1.2.9z | cream M16 5.6l4.1 1.5a1.3 1.3 0 0 1 .8 1.7l-3.7 10.3a1.3 1.3 0 0 1-1.2.9z | white #8,3.8,8,16.2,1.2 | red M12 15.4s-2.7-1.7-2.7-3.8a1.5 1.5 0 0 1 2.7-.8 1.5 1.5 0 0 1 2.7.8c0 2.1-2.7 3.8-2.7 3.8z',
  hearth: 'stone M3.4 5.4h17.2v15.4H3.4z | fine M3.4 9.4h3.4M17.2 9.4h3.4M3.4 13.2h2.8M17.8 13.2h2.8M3.4 17h2.8M17.8 17h2.8 | ~ink M6.6 20.8v-6.6a5.4 5.4 0 0 1 10.8 0v6.6z | coral M12.4 10.6c.5 2.2-.8 3-1.4 4-.5-.4-.7-.9-.8-1.5-1.1 1-1.8 2.2-1.8 3.7 0 2.3 1.6 3.7 3.7 3.7s3.7-1.4 3.7-3.7c0-2.6-1.5-4.6-3.4-6.2z | ~gold M12.1 15.6c1 1 1.6 1.8 1.6 2.8a1.7 1.7 0 0 1-3.4 0c0-.8.4-1.3.8-1.9.3.4.5.5.7.6.1-.5.1-1 .3-1.5z | wood #1.6,2.8,20.8,3.2,.7',
  heart: 'red M12 21S2.6 15.4 2.6 9.2c0-3.2 2.3-5.4 5-5.4 2 0 3.7 1.1 4.4 2.9.7-1.8 2.4-2.9 4.4-2.9 2.7 0 5 2.2 5 5.4C21.4 15.4 12 21 12 21z | hi M5.9 9c0-1.3.8-2.3 1.9-2.5',
  help: 'leaf @12,12,9.8 | =white M8.6 9.4c.1-2.3 1.5-3.6 3.5-3.6 2.1 0 3.5 1.2 3.5 3.1 0 2.5-3.4 2.6-3.4 5.1 | ~white @12.2,17.6,1.5',
  home: 'bark #15.4,4,3,5.6,.3 | cream M4.8 20.8v-9L12 5.4l7.2 6.4v9z | red M1.6 12.2 12 3l10.4 9.2-1.9 2.1L12 6.8l-8.5 7.5z | wood M10 20.8v-4a2 2 0 0 1 4 0v4z | ~gold @12,11.8,1.4',
  inspect: 'wood M14.2 16l1.8-1.8 6 5.8a1.4 1.4 0 0 1-1.9 2z | gold @9.8,9.8,7.8 | sky @9.8,9.8,5.4 | hi M6.6 9.4c.2-1.5 1.1-2.4 2.4-2.8',
  invite: 'river M1.8 20.8c0-4.8 3-7.8 7.4-7.8s7.4 3 7.4 7.8z | skin @9.2,7.4,4 | bark M5.2 7.2C5 4.4 6.6 2.8 9.2 2.8s4.2 1.6 4 4.4c-1.7-.1-3.1-.7-4-1.8-.9 1.1-2.3 1.7-4 1.8z | leaf M17.4 4.8h2.8v2.9h2.9v2.8h-2.9v2.9h-2.8v-2.9h-2.9V7.7h2.9z',
  land: 'leaf M1.6 20.8c1.6-5.4 5-8 9-8 5.4 0 9.4 3 11.8 8z | line M8 14V2.8 | red M8 2.8l6.8 2.5L8 7.8z | gold @17.4,8.6,3.8 | ~cream @17.4,8.6,1.3',
  lantern: 'line M12 1v2.4 | slate M6.8 7.4l2-4h6.4l2 4z | straw M7.2 7.4h9.6l-1 10.4H8.2z | coral M12 8.8c2.2 2 2.8 3.6 2.8 4.8a2.8 2.8 0 0 1-5.6 0c0-1.2.6-2.8 2.8-4.8z | ~gold @12,13.9,1.2 | slate #6.4,17.4,11.2,3.4,.8',
  layout: 'white #2.8,2.8,18.4,18.4,1.4 | leaf #5.4,5.4,5.6,5.6,.6 | coral #13,5.4,5.6,5.6,.6 | gold #5.4,13,13.2,5.6,.6',
  ledger: 'river #2.8,2.4,18.4,19,1.4 | white #5.4,4.6,13.2,14.6,.5 | fine M7.6 8.4h4.4M7.6 11.8h4.4M7.6 15.2h4.4M15.6 8.4h1.4M15.6 11.8h1.4M15.6 15.2h1.4 | ~red #13.2,5.4,1.1,13',
  letter: 'white #2,4.8,20,14.6,1.4 | cream M2.6 5.4 12 13.6l9.4-8.2c-.3-.4-.6-.6-1-.6H3.6c-.4 0-.7.2-1 .6z | red @12,13,2.9 | ~coral @12,13,1.2',
  loan: 'white #4.4,9,3.4,9.2,.2 #10.3,9,3.4,9.2,.2 #16.2,9,3.4,9.2,.2 | gold M2 9.2 12 2.6l10 6.6z | ~red @12,6.6,1.2 | stone #2.2,17.8,19.6,3,.4',
  lock: '+slate M7.8 11V7.8a4.2 4.2 0 0 1 8.4 0V11 | gold #4.4,10.4,15.2,10.8,1.8 | ~ink @12,14.8,1.6 M11.2 15h1.6l.6 3.4h-2.8z',
  map: 'leaf M2.2 5.6 8.8 3v15.8l-6.6 2.6z | straw M8.8 3l6.4 2.6v15.8l-6.4-2.6z | sky M15.2 5.6 21.8 3v15.8l-6.6 2.6z | =red M10.4 9.8l3.2 3.4M13.6 9.8l-3.2 3.4 | fine M4.6 15.2l1.6-1.4M17.6 9.6q1-.8 2 0M17.6 13q1-.8 2 0',
  market: 'cream M4.4 10.4h15.2v10.4H4.4z | wood M12.6 20.8v-5.6H17v5.6z | river #6.6,14,4,3.6,.3 | red M4.6 3h14.8l2.8 6.6v.8a2.55 2.55 0 0 1-5.1 0 2.55 2.55 0 0 1-5.1 0 2.55 2.55 0 0 1-5.1 0 2.55 2.55 0 0 1-5.1 0v-.8z | ~white M8.4 3.8h3.2v5.8H7.3zM15.6 3.8h3.2l2.3 5.6h-4.4z | ~white M7.5 10.2h4c0 1.2-.8 2-2 2s-2-.8-2-2zM17.7 10.2h3.8c-.1 1.2-.8 2-1.9 2s-1.9-.8-1.9-2z | fine M2.2 9.8h19.6',
  move: 'gold M12 1.6l4 4.4h-2.4v4.4H18V8l4.4 4-4.4 4v-2.4h-4.4V18H16l-4 4.4L8 18h2.4v-4.4H6V16l-4.4-4L6 8v2.4h4.4V6H8z',
  needs: 'cream M4.8 20.8v-9L12 5.4l7.2 6.4v9z | river M1.6 12.2 12 3l10.4 9.2-1.9 2.1L12 6.8l-8.5 7.5z | red M12 19.2s-4.2-2.4-4.2-5.3a2.2 2.2 0 0 1 4.2-1 2.2 2.2 0 0 1 4.2 1c0 2.9-4.2 5.3-4.2 5.3z',
  note: 'straw M4 4.4h16v11.8l-5 5H4z | white M15 21.2v-5h5z | fine M7.2 10.6h9.6M7.2 13.8h6.2 | red @12,4.6,2.4 | ~coral @11.3,3.9,.8',
  notebook: 'night #4,2.6,16,18.6,1.4 | white #7.4,4.4,10.8,15,.5 | line M2.6 6.8h3.6M2.6 10.4h3.6M2.6 14h3.6M2.6 17.6h3.6 | fine M9.8 8h5.4M9.8 11h3 | gold M12.2 15.6l6.4-9 2.9 2-6.4 9-3.5 1.6z | ~ink M12 16.6l1.6 1.2-2 1z',
  path: 'bark #17.8,8.2,1.5,4.6 | moss @18.6,6.4,3.1 | leaf M1.6 20.8v-6.6c3-3.6 6.2-4.8 10.4-4.8s7.4 1.2 10.4 4.8v6.6z | straw M6.6 20.8c.8-3.2 5.4-3.8 5.4-5.8 0-1.6-2.8-1.8-2.6-4 .1-.7.3-1.2.7-1.6h2.6c-.4.4-.6.9-.5 1.4.1 1.6 4.6 2 4.6 5.2 0 2.4-2 2.8-2.6 4.8z',
  patterns: 'leaf M1.4 6h21.2v14.6H1.4z | white M12 7C9.4 4.6 6.4 3.8 2.8 4.2v13.6c3.6-.4 6.6.4 9.2 2.8z | white M12 7c2.6-2.4 5.6-3.2 9.2-2.8v13.6c-3.6-.4-6.6.4-9.2 2.8z | ~red M4.6 11l2.8-2.8L10.2 11.6v.8L4.6 11.8z | ~gold M5.4 11.9l4 .5v3.4l-4-.7z | fine M14.4 9.4c1.4-.6 2.8-.8 4.4-.8M14.4 12.6c1.4-.6 2.8-.8 4.4-.8M14.4 15.8c1-.4 1.9-.6 2.8-.7',
  pause: 'solid #6,5,3.8,14,.9 #14.2,5,3.8,14,.9',
  people: 'river M10.4 20.8c0-5 2.2-7.8 6-7.8s6 2.8 6 7.8z | skin @16.4,8.8,3.3 | gold M13.1 8.4c0-2.6 1.2-4 3.3-4s3.3 1.4 3.3 4c-1.4-.1-2.5-.6-3.3-1.5-.8.9-1.9 1.4-3.3 1.5z | coral M1.6 20.8c0-5.4 2.6-8.4 7-8.4s7 3 7 8.4z | skin @8.6,7.6,4 | bark M4.6 7.4c0-3.2 1.5-4.8 4-4.8s4 1.6 4 4.8c-1.7-.2-3.1-.8-4-1.9-.9 1.1-2.3 1.7-4 1.9z',
  person: 'river M3 20.8c0-5.2 3.4-8.4 9-8.4s9 3.2 9 8.4z | ~white M9.6 12.8h4.8L12 16.4z | skin @12,7.6,4.5 | bark M7.5 7.4c-.2-3.4 1.6-5.2 4.5-5.2s4.7 1.8 4.5 5.2c-1.9-.1-3.4-.8-4.5-2-1.1 1.2-2.6 1.9-4.5 2z',
  photo: 'slate M2.6 7.2h4l1.8-3.2h7.2l1.8 3.2h4a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H2.6a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1z | white @12,13.4,5.2 | river @12,13.4,3.2 | ~white @10.8,12.2,1 | ~gold @19.2,10.2,1.1',
  ping: '=coral M6.2 5.8a8.6 8.6 0 0 0 0 12.4M17.8 5.8a8.6 8.6 0 0 1 0 12.4 | red @12,12,3.5',
  plan: 'river #2.2,3.8,19.6,16.4,1 | wash M8.4 4.8v14.4M3 9h18 | hi M10.4 17.2v-5l3.9-3.2 3.9 3.2v5z',
  play: 'solid M7 4.6v14.8L19.2 12z',
  policies: 'sky M21.4 2C14.6 2.6 9.4 7 7.8 14.4l1.9 1.9c7-1.2 11.3-6.4 11.7-14.3z | fine M17.4 6.2 9 15 | line M8.8 15.2l-2.4 2.6 | night M2.2 16.2h7.6v3.4a1.6 1.6 0 0 1-1.6 1.6H3.8a1.6 1.6 0 0 1-1.6-1.6z | ~white #3.4,17.6,2.6,1.4',
  pond: 'line M19.2 15V5.4M21.4 15.6V8.6 | wood #18.3,3,1.8,4.8,.9 | river @12,16.2,10.4,5 | hi M15 18.8q1.5-.9 3 0M5.4 18.8q1.5-.9 3 0 | white M5.2 12.8c.2 2.8 2.4 4.2 5.4 4.2s5.2-1.8 5.4-4.8c-2 1.2-3.8 1.2-5.2.2.6-3-.6-5.2-3-5.2S5 9.4 5.2 12.8z | gold M5.3 9.6l-2.9 1 2.8 1.2z | ~ink @7.4,10,.7',
  project: 'coral #6.4,10,11.2,10.8,.3 | fine M6.4 13.6h11.2M6.4 17.2h11.2M10 10v3.6M14 10v3.6M12 13.6v3.6M10 17.2v3.6M14 17.2v3.6 | wood #3,2.8,2.2,18.2,.5 #18.8,2.8,2.2,18.2,.5 | wood #1.6,6.6,20.8,2.4,.5 | wood #1.6,13.2,4.6,2.4,.5 #17.8,13.2,4.6,2.4,.5',
  rank: 'red M6.8 3.6h14l-4 4.8 4 4.8h-14z | ~gold M7.6 7.4h9l-.8 1 .8 1h-9z | wood #4.6,2.8,2.4,18.4,.9 | gold @5.8,2.9,1.8',
  reports: 'white M4 2.6h11.4L20 7.2v14H4z | stone M15.4 2.6v4.6H20z | red #7,13.2,2.8,5.2,.2 | gold #10.8,10,2.8,8.4,.2 | leaf #14.6,12,2.8,6.4,.2',
  requests: 'white M1.6 3.2h13.8v9.6H8.8l-3.8 3.6v-3.6H1.6z | fine M4.6 6.6h7.6M4.6 9.4h4.8 | coral M10.4 9.6h12v8.6h-2.2v3.6l-3.8-3.6h-6z | ~white @13.4,13.9,1 @16.4,13.9,1 @19.4,13.9,1',
  rings: '+gold @8.4,14.4,5.4 | +gold @15.6,14.4,5.4 | +gold M12.2 10.4a5.4 5.4 0 0 1 1.6 3.4 | sky M15.6 1.8l2.6 2.6-2.6 4-2.6-4z',
  road: 'slate M8.4 3h7.2l5.4 18H3z | hi M12 5.2v2.6M12 10.4v3.2M12 16.4v3.4',
  seaside: 'gold @15.4,8.4,4.8 | river M1.6 12.8q2.6-2.2 5.2 0t5.2 0 5.2 0 5.2 0V21H1.6z | hi M4.2 16.6q1.9-1.4 3.8 0t3.8 0 3.8 0 3.8 0 | straw M1.6 21c2.4-1.8 6.4-2.4 10.4-1.4s7.4 1 10.4-.4V21z',
  settings: 'line M2.4 6h19.2M2.4 12h19.2M2.4 18h19.2 | coral @8.4,6,2.8 | gold @15.8,12,2.8 | river @7,18,2.8',
  smile: 'gold @12,12,9.6 | ~ink @8.8,9.8,1.3 @15.2,9.8,1.3 | ~coral @6,13.2,1.3 @18,13.2,1.3 | line M7.6 13.8c1 2.6 2.6 3.7 4.4 3.7s3.4-1.1 4.4-3.7',
  smoke: 'stone @9.6,7.4,2.7 | white @14,4.8,3.4 | white @19,7,2.9 | coral M5.4 12.6h7.8l1.2 8.2H4.2z | fine M5 16.4h8.8 | bark #4,10.4,10.6,2.7,.4',
  snowflake: '+sky M12 2.6v18.8M3.9 7.3l16.2 9.4M3.9 16.7l16.2-9.4 | ~white @12,12,1.8',
  soilstone: 'stone M2 20.8c0-5 2.4-8.4 6.2-8.4s6.2 3.4 6.2 8.4z | fine M6 17.4l2.6-1.8M9.4 19l2-1.2 | line M18 20.8v-7.4 | leaf M18 15.6c-3-.2-4.4-2-4.4-5 3 .2 4.4 2 4.4 5zM18 13.8c2.8-.2 4-1.8 4-4.6-2.8.2-4 1.8-4 4.6z | line M1.6 21h20.8',
  spring: `line M12 21V9.4 | leaf M12 17c-5 .2-7.6-2-8-6.2 4.8-.2 7.6 1.8 8 6.2z | leaf M12 19.4c4.2 0 6.4-1.8 6.8-5.4-4.2-.2-6.4 1.6-6.8 5.4z | rose ${PETALS_HIGH} | gold @12,6.2,1.8`,
  status: 'white M12 2c5.8 0 10.2 3.6 10.2 8.4s-4.4 8.4-10.2 8.4c-.7 0-1.4 0-2-.1L5.8 22v-4.8c-2.6-1.5-4-4-4-6.8C1.8 5.6 6.2 2 12 2z | =red M12 6v5.4 | ~red @12,14.6,1.5',
  stores: 'red M3.4 9.2 12 3l8.6 6.2v11.6H3.4z | bark M1.4 10 12 2l10.6 8-1.3 1.8L12 4.9l-9.3 6.9z | white #7.2,12.2,9.6,8.6,.4 | fine M7.2 12.2l9.6 8.6M16.8 12.2l-9.6 8.6 | ~cream @12,8.6,1.3',
  storybook: 'white #5.4,4.6,14.6,16.6,1 | red #3.8,2.6,15.4,16.8,1.2 | bark M5 2.6h2.4v16.8H5A1.2 1.2 0 0 1 3.8 18.2V3.8A1.2 1.2 0 0 1 5 2.6z | gold M13.3 5.4l1.6 3.3 3.6.5-2.6 2.5.6 3.6-3.2-1.7-3.2 1.7.6-3.6-2.6-2.5 3.6-.5z',
  street: 'stone M8 3h8l5.4 18H2.6z | fine M7 7.2h10M5.8 11.8h12.4M4.4 16.4h15.2M10.2 3l-.4 4.2M13.8 3l.4 4.2M8.4 7.2l-.8 4.6M12 7.2v4.6M15.6 7.2l.8 4.6M9.8 11.8l-.6 4.6M14.2 11.8l.6 4.6M7 16.4 5.8 21M12 16.4V21M17 16.4l1.2 4.6',
  summer: 'gold M12 1.6l2.3 4.7 5-1.6-1.6 5L22.4 12l-4.7 2.3 1.6 5-5-1.6L12 22.4l-2.3-4.7-5 1.6 1.6-5L1.6 12l4.7-2.3-1.6-5 5 1.6z | straw @12,12,4.6 | hi M9.6 11c.3-.9.9-1.5 1.8-1.8',
  thread: '=red M16.6 15.6c3.4.8 5-.6 5.4-3 | red #7,6.4,10,11.4,.3 | fine M7 9.4l10-1.8M7 12.6l10-1.8M7 15.8l10-1.8 | wood #5,2.8,14,3.8,1 | wood #5,17.2,14,3.8,1',
  threat: 'red M12 2l9 3.2v6.4c0 5-3.6 8.6-9 10.6-5.4-2-9-5.6-9-10.6V5.2z | =white M12 6.8v5.4 | ~white @12,15.6,1.5',
  town: 'cream M2.4 20.8v-7.6L8.2 8l5.8 5.2v7.6z | red M.9 14.2 8.2 7.4l7.3 6.8-1.6 1.7-5.7-5.2-5.7 5.2z | gold #6.4,15,3.6,3.4,.2 | straw M18.6 2.2a5.6 5.6 0 1 0 4 8.6 4.8 4.8 0 0 1-4-8.6z | line M18.6 20.8v-5 | gold @18.6,14.6,1.7',
  townbook: 'white #5.4,4.6,14.6,16.6,1 | plum #3.8,2.6,15.4,16.8,1.2 | night M5 2.6h2.4v16.8H5A1.2 1.2 0 0 1 3.8 18.2V3.8A1.2 1.2 0 0 1 5 2.6z | gold M9.8 13.6V9.4l3.5-3 3.5 3v4.2z | ~plum #12.3,10.6,2,3 | red M14.4 18.8h3v4l-1.5-1.2-1.5 1.2z',
  trade: 'fine M5 6.4 2 13.6M5 6.4l3.2 7.2M19 6.4l-3.2 7.2M19 6.4l3 7.2 | wood #10.9,4.6,2.2,15,.5 | gold #3.2,4.8,17.6,2.2,1.1 | gold @12,3.6,1.8 | gold M1 13.4h8.2a4.1 3.6 0 0 1-8.2 0z | gold M14.8 13.4H23a4.1 3.6 0 0 1-8.2 0z | wood #7,18.6,10,2.4,.9',
  traffic: 'wood @12,12,9.8 | cream @12,12,7 | line M12 5.2v13.6M5.2 12h13.6M7.2 7.2l9.6 9.6M16.8 7.2l-9.6 9.6 | bark @12,12,2.2',
  trash: 'line M9 4.8V2.6h6v2.2 | stone M5.2 7.4h13.6l-1.1 13.4H6.3z | fine M9.2 10.6l.5 7M12 10.6v7M14.8 10.6l-.5 7 | slate #3.6,4.6,16.8,3,.8',
  tree: 'bark #10.4,14,3.2,7,.6 | leaf M12 2c3.6 0 5.8 2.1 6 4.8 2.4.6 3.6 2.4 3.6 4.4 0 3-2.4 5.2-5.6 5.2H8c-3.2 0-5.6-2.2-5.6-5.2 0-2 1.2-3.8 3.6-4.4C6.2 4.1 8.4 2 12 2z | ~moss M20.8 11.2c0 2.6-2 4.4-4.8 4.4H8c-1.5 0-2.8-.5-3.7-1.4 5 1.4 11.8.4 14.6-6 1.2.6 1.9 1.7 1.9 3z | ~red @8.4,9.4,1.3 @13.6,7.4,1.3 @15.4,12.2,1.3 @10.6,13,1.3',
  trial: 'river M8.2 14 5.6 21.8l3.4-1 3 1.6 3-1.6 3.4 1-2.6-7.8z | gold @12,9.2,7.4 | white @12,9.2,5 | =moss M9.2 9.4l2 2 3.8-4',
  undo: 'sym M8.8 4.6 4.2 9.2l4.6 4.6M4.8 9.2h9a5.4 5.4 0 0 1 0 10.8H9',
  up: 'sym M12 19.5V4.9M5.8 10.8 12 4.6l6.2 6.2',
  wages: 'cream M8.8 8.4 7 3.4l2.9 1.1L12 3l2.1 1.5L17 3.4l-1.8 5z | cream M8.2 8.6h7.6c3.6 2.8 5.4 5.8 5.4 8.2 0 3-2.6 4.4-9.2 4.4s-9.2-1.4-9.2-4.4c0-2.4 1.8-5.4 5.4-8.2z | red #7.4,7.6,9.2,2.2,1.1 | gold @12,15.2,3.4 | ~cream @12,15.2,1.2',
  wall: 'stone M2 20.8V7h4.2v2.8H10V7h4v2.8h3.8V7H22v13.8z | fine M2 13.6h20M2 17.2h20M8 9.8v3.8M16 9.8v3.8M12 13.6v3.6M5.4 13.6v3.6M18.6 13.6v3.6M8.6 17.2v3.6M15.4 17.2v3.6',
  warmth: 'red M12.6 1.6c.8 4.2-1.2 5.8-2.4 7.6-.8-.8-1.2-1.9-1.2-3.2-2.8 2.2-4.6 5.2-4.6 8.6 0 4.2 3.2 7 7.6 7s7.6-2.8 7.6-7c0-5.2-2.8-9.4-7-13z | gold M12.2 10.6c1.8 1.9 3.4 3.6 3.4 6 0 2.2-1.6 3.8-3.6 3.8s-3.6-1.4-3.6-3.4c0-1.7.9-2.8 1.8-3.9.4.6.8 1.1 1.3 1.3.2-1.2.2-2.4.7-3.8z',
  watch: 'night M12 2l9 3.2v6.4c0 5-3.6 8.6-9 10.6-5.4-2-9-5.6-9-10.6V5.2z | gold M12 6l1.8 3.6 4 .6-2.9 2.8.7 4-3.6-1.9L8.4 17l.7-4-2.9-2.8 4-.6z',
  winter: '+sky M12 2.6v18.8M3.9 7.3l16.2 9.4M3.9 16.7l16.2-9.4 | ~white @12,12,1.8',
  wishes: 'gold M12 1.8l3.1 6.4 7 1-5.1 4.9 1.2 7L12 17.8l-6.2 3.3 1.2-7-5.1-4.9 7-1z | hi M7.6 11l2.6-.5 1-2.2',
  wrench: 'slate M21.3 6l-3.5 3.5-3.3-.9-.9-3.3 3.5-3.5a6.2 6.2 0 0 0-7.9 8L2.8 16.2a3 3 0 0 0 4.3 4.3l6.5-6.6A6.2 6.2 0 0 0 21.3 6z | ~white @5.2,18.4,1.1',
  zone: 'leaf #2.8,2.8,8.8,8.8,1 | gold #12.4,2.8,8.8,8.8,1 | coral #2.8,12.4,18.4,8.8,1 | hi M5 7.2h4.4M14.6 7.2H19M5 16.8h14',
  'zone-farmland': 'gold M9.4 14.6h5.2l2.6 6.2H6.8z | fine M10.6 16.6l-1 4.2M13.4 16.6l1 4.2 | gold M10.4 13C5.6 12.6 2.8 9 3 3.6c5 1.2 7.8 4.6 7.4 9.4z | gold M13.6 13c4.8-.4 7.6-4 7.4-9.4-5 1.2-7.8 4.6-7.4 9.4z | gold M12 13.4c-3.4-3-3.4-8.2 0-12 3.4 3.8 3.4 9 0 12z | fine M12 5v5.4M6.4 6.8l2.4 3.4M17.6 6.8l-2.4 3.4 | red #7.8,12.6,8.4,2.8,1.3',
  'zone-homes': 'bark #15.4,4,3,5.6,.3 | cream M4.8 20.8v-9L12 5.4l7.2 6.4v9z | red M1.6 12.2 12 3l10.4 9.2-1.9 2.1L12 6.8l-8.5 7.5z | wood M10 20.8v-5h4v5z',
  'zone-shops': 'cream M4.4 10.4h15.2v10.4H4.4z | wood M9.4 20.8v-5.4h5.2v5.4z | red M4.6 3h14.8l2.8 6.6v.8a2.55 2.55 0 0 1-5.1 0 2.55 2.55 0 0 1-5.1 0 2.55 2.55 0 0 1-5.1 0 2.55 2.55 0 0 1-5.1 0v-.8z | ~white M8.4 3.8h3.2v5.8H7.3zM15.6 3.8h3.2l2.3 5.6h-4.4z | ~white M7.5 10.2h4c0 1.2-.8 2-2 2s-2-.8-2-2zM17.7 10.2h3.8c-.1 1.2-.8 2-1.9 2s-1.9-.8-1.9-2z',
  'zone-workshops': 'wood #10.6,8.6,2.8,13,1.3 ^42 | slate M4.8 3.2h10.4c2.4 0 3.8 1.6 4.2 4.4-1.6-1.2-3-1.4-4.6-1.2v3H4.8z ^42',
  zones: 'leaf #2.8,2.8,8.8,8.8,1 | gold #12.4,2.8,8.8,8.8,1 | coral #2.8,12.4,18.4,8.8,1 | white M4.9 9.6V7l2.3-2.1L9.5 7v2.6z | hi M14.6 5.6v3.2M16.8 5.6v3.2M19 5.6v3.2',
};

/** @cx,cy,r and #x,y,w,h,r written out as path data. */
export function outline(d: string): string {
  return d
    .replace(/@(-?[\d.]+),(-?[\d.]+),([\d.]+)(?:,([\d.]+))?/g, (_, x, y, rx, ry = rx) => {
      const wide = 2 * Number(rx);
      return `M${Number(x) - Number(rx)} ${y}a${rx} ${ry} 0 1 0 ${wide} 0a${rx} ${ry} 0 1 0-${wide} 0z`;
    })
    .replace(/#(-?[\d.]+),(-?[\d.]+),([\d.]+),([\d.]+)(?:,([\d.]+))?/g, (_, x, y, w, h, r = '0') => {
      const n = Number(r);
      const [across, down] = [Number(w) - 2 * n, Number(h) - 2 * n];
      const turn = (dx: number, dy: number) => (n ? `a${n} ${n} 0 0 1 ${dx} ${dy}` : '');
      return `M${Number(x) + n} ${y}h${across}${turn(n, n)}v${down}${turn(-n, n)}h${-across}${turn(-n, -n)}v${-down}${turn(n, -n)}z`;
    });
}

/** What a layer's first word draws: the classes of styles/pictograms.css, back to front. */
export function classes(word: string): string[] {
  const paint = word.slice(1);
  if (word[0] === '~') return [`flat of-${paint}`];
  if (word[0] === '=') return [`brush of-${paint}`];
  if (word[0] === '+') return ['cord-ink', `cord of-${paint}`];
  if (['line', 'fine', 'hi', 'wash', 'sym', 'solid'].includes(word)) return [word];
  return [`inked of-${word}`];
}

/** A pictogram from its line of layers, on the 24 by 24 sheet they are all drawn on. */
export function draw(layers: string): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" class="pictogram" aria-hidden="true">
      {layers.split(' | ').flatMap((layer, i) => {
        const at = layer.indexOf(' ');
        const [d = '', turned] = layer.slice(at + 1).split(' ^');
        const path = outline(d);
        const transform = turned && turned !== '0' ? `rotate(${turned} 12 12)` : undefined;
        return classes(layer.slice(0, at)).map((cls) => (
          <path key={`${i}${cls}`} class={cls} d={path} transform={transform} />
        ));
      })}
    </svg>
  );
}

const ICONS: Record<string, () => JSX.Element> = Object.fromEntries(
  Object.entries(DRAWN).map(([id, layers]) => [id, () => draw(layers)]),
);

// The Cart lane tool's id is "lane"; it wears the cart.
ICONS.lane = ICONS.cart!;

/** A tool's icon: by its id, else by the icon it names (Earthworks' id is "terrain"). */
export function toolIcon(id: string, icon: string): (() => JSX.Element) | null {
  return ICONS[id] ?? ICONS[icon] ?? null;
}

export function ToolIcon({ id, fallback }: { id: string; fallback: string }) {
  const icon = toolIcon(id, fallback);
  return icon ? icon() : <>{fallback}</>;
}

/** Every pictogram's id, for the sheet that shows them all and the test that draws them. */
export const iconIds: readonly string[] = Object.keys(ICONS);

/** A small inline icon by id (panels and chips). Unknown ids draw nothing. */
export function Glyph({ id, class: cls }: { id: string; class?: string }) {
  // "good:bread" borrows a good's own portrait (alerts name the good they are about).
  if (id.startsWith('good:')) return <GoodIcon good={id.slice(5)} class={cls} />;
  const icon = ICONS[id];
  return icon ? <span class={`glyph ${cls ?? ''}`}>{icon()}</span> : null;
}
