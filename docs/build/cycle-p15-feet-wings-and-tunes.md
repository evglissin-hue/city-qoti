# P15: Feet, wings and tunes

**Iteration**: polish, after V10. **Depends on**: V10 (stacked on that branch). No rule of the simulation, the content, the protocol or the server changes, and every valley opens as it was.

The owner, 2026-12-25, after an evening with the live game (`main` at `2882b0cc4`):

> So the visual style is pretty amazing. However, one thing is ... sometimes the graphics have this a bit of a paper style look. I noticed it in a few places, and I think we could tone it down a bit. Additionally, even with paused game sometimes still results in villagers moving. Additionally, the normal animation of villagers moving sometimes is a bit awkward. Even at 1x speed, they are sort of synchronously running or something like this. It looks a bit strange. Birds freeze mid-air. Not sure why that is happening. Also, the soundtracks, when you move in between village and nature, that sort of abruptly changes back and forth, can be a bit smoother.

(The rest of that note, the first hour and the choosing of a valley, is P16.)

## Goal

Everything that moves, moves as such a thing would; and the picture keeps its style with less of the cut-out in it.

## What was wrong, and why

1. **Folk ran, level with one another.** The sim's day is eight minutes, so its walkers do two tiles a second on a road. A figure is a third of a tile tall: that is six of its own heights a second, a sprint. The gait knew it and made it a run (`gearStride`). Everybody has the same speed, sets off in the same tick, and arrives together.
2. **A pause was not one.** The sim stops, and so do its walkers, but everything the client stages by itself (a dance, a doorstep, a snowball fight, folk shifting their weight and waving, hens, dogs) read the page's clock and carried on.
3. **Birds hung in the air.** Their places came from the game's clock and their wingbeats from the page's. In a pause they stood in the sky, flapping. In the slow dusk and on an evening walk they flew at a half and a third of their speed.
4. **The soundtrack flipped.** A fiddler within twelve tiles of the view took over from the score at once (a time constant of one second each way), so a pan of a dozen tiles there and back was four changes of music. The town's own musicians changed over in two seconds and began their tune again each time. The mix listened from wherever the camera was that half second.
5. **Close to, green things were cut out of paper.** The pen drew half a line round every leaf and blade, each leaf was one flat tone with a dark rim, the inside of a crown was a smooth ball, and a blade of grass ended in a square dark foot on a lighter ground.

## What was built

| | What | Where |
|---|---|---|
| 1 | A walk for everybody: each figure follows its resident's way at a stroll of its own, and goes home on foot after the resident is in | `render/pace.ts` (pure, `pace.test.ts`), `render/layers/agents.ts`, `Mirror.folk` |
| 2 | Into and out of a staged scene on foot; nobody staged before they are there | `render/layers/agents.ts`, `PoseFrame.there` |
| 3 | The town's own time, held through a pause | `render/townTime.ts`, `RenderLayer.town`, `PoseFrame.now` and `beat` |
| 4 | The birds' own time | `render/birdsTime.ts`, `render/layers/birds.ts` |
| 5 | An ear that follows the camera; dwell and linger for a street's tune; tunes that go on where they were | `audio/ear.ts`, `spots.ts`, `musicians.ts`, `duck.ts`, `engine.ts` |
| 6 | Less ink on green, folded leaves, leaves inside a crown, grass that grows out of its ground | `render/pen.ts`, `packages/art/src/leafCard.ts`, `render/treeMaterial.ts`, `render/layers/meadow.ts` |

## As built

One day of the grown village (167 folk), turn by turn, with the whole town in the picture:

| | The sim | Drawn |
|---|---|---|
| Speed of a walk, the middle one | 1.99 tiles/s | 0.65 |
| The quickest one in twenty | 2.06 | 1.04 |
| Folk on their feet at 8 to 9 in the morning | 80 | 127, of them 44 on their way to a door their resident is already in at |
| Folk seated in the evening (18 to 21) | 10.0 | 7.5 there, the rest on their way |

A figure is some twelve tiles behind at the middle of the day, about a quarter of a minute. Sums over all of it cost 0.12 ms a frame.

- **The evening's benches pay for the walk**: a quarter of those the sim has seated are still walking there. Out of the picture nobody has to walk, so close to a bench nearly all of it is taken.
- **What still runs**: 3x. Time goes three times as fast there and legs with it.
- **Not heard by anybody yet.** The changes of music are held to their timings by tests, on the audio clock; nobody has listened to them.
- **Not seen on a real graphics chip.** The leaves inside a crown are two more texture reads, only on lobes within about ten tiles of the eye.
