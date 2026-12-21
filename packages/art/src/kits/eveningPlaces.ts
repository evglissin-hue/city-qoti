// Where a Town spends its evenings (docs/spec/18-eras.md): the theater's lit front and fly tower,
// the inn with its sign and carriage arch, and the Lighthouse.
import { vary } from '../geometry';
import { palette } from '../palette';
import { shell, type Built } from './buildings';
import { doorPart, kitBuilder, type Face } from './parts';
import { streams } from './style';
import type { KitBuildOptions } from './types';
import { villageKit } from './village';

function start(opts?: KitBuildOptions): Built {
  return { s: kitBuilder(opts), anchors: { smoke: [], lights: [] } };
}

/** The theater. */
function theater(opts: KitBuildOptions | undefined): Built {
  const [w, d] = opts?.size ?? [4, 3];
  const [ex] = opts?.entrance ?? [2, d - 1];
  const { rnd } = streams(opts, 191);
  const { s, anchors } = start(opts);
  const x0 = 0.25;
  const x1 = w - 0.25;
  const z0 = 0.25;
  const z1 = d - 0.5;
  shell(s, {
    x0,
    z0,
    x1,
    z1,
    base: 0.12,
    wallH: 1.3,
    wall: 'brick',
    wallColor: vary(palette.brick, rnd, 0.5),
    trim: palette.timber,
    roof: {
      shape: 'hip',
      material: 'slate',
      color: palette.roofSlate,
      rise: 0.6,
      overhang: 0.12,
      ridgeAlongX: true,
    },
    rnd,
  });
  const front: Face = { dir: 'z+', plane: z1 };
  doorPart(s, front, ex + 0.5, 0.3, 0.6, palette.navy, palette.white, 'plank', 0.012);
  return { s, anchors };
}

/** The inn. */
function inn(opts: KitBuildOptions | undefined): Built {
  const [w, d] = opts?.size ?? [3, 3];
  const [ex] = opts?.entrance ?? [1, d - 1];
  const { rnd } = streams(opts, 192);
  const { s, anchors } = start(opts);
  const x0 = 0.25;
  const x1 = w - 0.25;
  const z0 = 0.25;
  const z1 = d - 0.5;
  shell(s, {
    x0,
    z0,
    x1,
    z1,
    base: 0.12,
    wallH: 1.3,
    wall: 'brick',
    wallColor: vary(palette.brick, rnd, 0.5),
    trim: palette.timber,
    roof: {
      shape: 'hip',
      material: 'slate',
      color: palette.roofSlate,
      rise: 0.6,
      overhang: 0.12,
      ridgeAlongX: true,
    },
    rnd,
  });
  const front: Face = { dir: 'z+', plane: z1 };
  doorPart(s, front, ex + 0.5, 0.3, 0.6, palette.navy, palette.white, 'plank', 0.012);
  return { s, anchors };
}

/** The Lighthouse. */
function lighthouse(opts: KitBuildOptions | undefined): Built {
  const [w, d] = opts?.size ?? [2, 2];
  const [ex] = opts?.entrance ?? [1, d - 1];
  const { rnd } = streams(opts, 193);
  const { s, anchors } = start(opts);
  const x0 = 0.25;
  const x1 = w - 0.25;
  const z0 = 0.25;
  const z1 = d - 0.5;
  shell(s, {
    x0,
    z0,
    x1,
    z1,
    base: 0.12,
    wallH: 1.3,
    wall: 'brick',
    wallColor: vary(palette.brick, rnd, 0.5),
    trim: palette.timber,
    roof: {
      shape: 'hip',
      material: 'slate',
      color: palette.roofSlate,
      rise: 0.6,
      overhang: 0.12,
      ridgeAlongX: true,
    },
    rnd,
  });
  const front: Face = { dir: 'z+', plane: z1 };
  doorPart(s, front, ex + 0.5, 0.3, 0.6, palette.navy, palette.white, 'plank', 0.012);
  return { s, anchors };
}

export const theaterKit = villageKit('theater', [4, 3], [2, 2], theater);
export const innKit = villageKit('inn', [3, 3], [1, 2], inn);
export const lighthouseKit = villageKit('lighthouse', [2, 2], [1, 1], lighthouse);
