// The walk's camera down real streets: the usual way of the two towns the client keeps for pictures, past
// every tree and post that stands there as it is drawn today. A new shape of tree that hangs over the road
// shows up here before it shows up in somebody's evening.
import { readFileSync } from 'node:fs';
import { buildView, type Walk } from '@qoti/sim';
import { expect, it } from 'vitest';
import { base64ToBytes } from '../../../../packages/sim/src/state/base64';
import { deserialize } from '../../../../packages/sim/src/state/serialize';
import { usualWay } from '../../../../packages/sim/src/systems/walk/way';
import { readValleyFile } from '../app/valleyFile';
import { StrollCamera } from '../input/stroll';
import { Mirror } from '../state/mirror';
import { StrollScene } from './strollScene';
import { groundY } from './surface';

/** A frame every tenth of a second, at a stroll of a tile in 1.8 s. */
const FRAME = 0.1;
const STEP = FRAME / 1.8;

it.for(['grown', 'town'])(
  'stands clear of every crown, or looks through it, all the way through the %s fixture',
  { timeout: 120_000 },
  (name) => {
    const file = readFileSync(new URL(`../app/fixtures/${name}.qoti`, import.meta.url));
    const state = deserialize(base64ToBytes(readValleyFile(new Uint8Array(file)).snapshot.data));
    const way = usualWay(state)!.way;
    const m = new Mirror();
    m.load(buildView(state));
    const walkers = [0, 1].map((seat) => ({ seat, from: 0 })) as Walk['walkers'];
    const now: Walk = {
      day: 0,
      stage: 'out',
      points: [],
      way,
      since: 100,
      sat: -1,
      walkers,
      went: [0, 1],
      sights: [],
    };
    m.walk.value = { ...m.walk.value!, now };
    const scene = new StrollScene(m);
    const camera = new StrollCamera();
    const built = (x: number, z: number): boolean => m.occupant(Math.floor(x), Math.floor(z)) !== 0;
    const walled = (x: number, z: number): boolean =>
      built(x - 0.2, z) || built(x + 0.2, z) || built(x, z - 0.2) || built(x, z + 0.2);
    let frames = 0;
    let through = 0;
    for (let step = 0; step < way.length; step += STEP) {
      scene.pin = step;
      scene.advance(FRAME);
      const p = camera.step(
        {
          path: scene.line!,
          step: scene.step,
          side: scene.of(0)!.side,
          ground: (x, z) => groundY(m, x, z),
          talls: scene.talls,
          walled,
        },
        FRAME,
      );
      frames++;
      if (p.through > 0.5) through++;
      const deep = Math.max(...scene.talls.map((t) => t.r - Math.hypot(t.x - p.x, t.z - p.z)));
      if (deep > 0.1)
        expect(p.through, `leaves over the lens at step ${step.toFixed(1)}`).toBeGreaterThan(0.2);
    }
    expect(scene.talls.length).toBeGreaterThan(20);
    // Where two crowns meet over a street the nearest leaves give way; for most of a walk nothing has to.
    expect(through / frames).toBeLessThan(0.25);
  },
);
