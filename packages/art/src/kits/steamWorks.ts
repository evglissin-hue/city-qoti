// The Age of Steam's works (docs/spec/18-eras.md): the steam mill with its engine house and tall
// stack, the Glassworks under its brick cone, and the Printing Press with its north lights.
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

/** The steam mill. */
function steamMill(opts: KitBuildOptions | undefined): Built {
  const [w, d] = opts?.size ?? [2, 3];
  const [ex] = opts?.entrance ?? [1, d - 1];
  const { rnd } = streams(opts, 171);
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

/** The Glassworks. */
function glassworks(opts: KitBuildOptions | undefined): Built {
  const [w, d] = opts?.size ?? [3, 2];
  const [ex] = opts?.entrance ?? [1, d - 1];
  const { rnd } = streams(opts, 172);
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

/** The Printing Press. */
function printingPress(opts: KitBuildOptions | undefined): Built {
  const [w, d] = opts?.size ?? [3, 2];
  const [ex] = opts?.entrance ?? [1, d - 1];
  const { rnd } = streams(opts, 173);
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

export const steamMillKit = villageKit('steam-mill', [2, 3], [1, 2], steamMill);
export const glassworksKit = villageKit('glassworks', [3, 2], [1, 1], glassworks);
export const printingPressKit = villageKit('printing-press', [3, 2], [1, 1], printingPress);
