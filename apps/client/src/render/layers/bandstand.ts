// P9H: the bandstand's program, drawn and heard. The plan is render/bandstand.ts; the agents layer
// draws the players and the listeners through the pose provider (bandstandPoses.ts). This layer puts
// the three instruments on the deck while the band plays (the festival's band props, held before
// each player) and publishes the tune as a live music spot (P7.0): within about twenty tiles the
// soundtrack gives way to it, as it does to the barn dance. A missing recording is no spot at all.
import { bandProps, ShapeBuilder } from '@qoti/art';
import { type Rot4 } from '@qoti/sim';
import { Mesh } from 'three';
import type { Mirror } from '../../state/mirror';
import { BAND_RANGE, bandPlaying, DECK, PLAYER_SPOTS, setBandSeason, type BandPlan } from '../bandstand';
import { bandNow, bandPlanOf } from '../bandstandPoses';
import { buildingMatrix, standLevel } from '../kitGeometry';
import { musicTick } from '../musicians';
import { registerSoundSpots, type SoundSpot } from '../soundSpots';
import type { LayerContext, RenderLayer } from './types';

const SEASON_NAMES = ['spring', 'summer', 'autumn', 'winter'];

/** How high above the deck the instruments are held (the festival stage's band holds them so). */
const HELD = 0.34;

/** The band's tune as a sound spot at `tick`, or none (pure, for the tests). */
export function bandSpots(plan: BandPlan, tick: number): SoundSpot[] {
  if (!bandPlaying(plan, tick) || !plan.sound) return [];
  return [
    {
      key: `bandstand:${plan.stand}`,
      sound: plan.sound,
      x: plan.x,
      z: plan.z,
      play: 'loop',
      music: true,
      range: BAND_RANGE,
    },
  ];
}

/** The instruments' geometry for a plan, in world space (players' spots turned back to kit space). */
function instruments(m: Mirror, plan: BandPlan): Mesh['geometry'] | null {
  const b = plan.stand !== null ? m.buildings.get(plan.stand) : undefined;
  if (!b) return null;
  const s = new ShapeBuilder('high');
  // Kit-local: the deck's middle with the three spots across it, facing the steps (+z).
  bandProps(
    s,
    PLAYER_SPOTS.map(([dx, dz]) => [DECK.x + dx, DECK.z + dz] as const),
    DECK.y + HELD,
  );
  const g = s.build();
  const rot = b.rot as Rot4;
  g.applyMatrix4(buildingMatrix(b.def, b.x, b.z, rot, standLevel(m, b.def, b.x, b.z, rot)));
  return g;
}

export function bandstandLayer(): RenderLayer {
  let ctx: LayerContext | null = null;
  let off: (() => void) | null = null;
  let mesh: Mesh | null = null;
  let shown = '';

  function drop(): void {
    if (!mesh) return;
    ctx?.scene.remove(mesh);
    mesh.geometry.dispose();
    mesh = null;
  }

  return {
    id: 'bandstand',
    motion: 'static',
    init(c) {
      ctx = c;
      // Shots: the debug URL's season (the valley is dressed for it) plans the band too.
      if (typeof location !== 'undefined' && /[?&]debug\b/.test(location.search)) {
        const si = SEASON_NAMES.indexOf(new URLSearchParams(location.search).get('season') ?? '');
        if (si >= 0) setBandSeason(si);
      }
      off = registerSoundSpots('bandstand', () => {
        const m = c.mirror;
        return bandSpots(bandPlanOf(m), musicTick(m.tick.value));
      });
    },
    update() {
      // The plan follows the Mirror on its own; the frame sees when the band starts and stops.
    },
    frame() {
      if (!ctx) return false;
      const m = ctx.mirror;
      const { plan, tick } = bandNow();
      const b = plan?.stand != null ? m.buildings.get(plan.stand) : undefined;
      const key =
        plan && b && bandPlaying(plan, tick) ? `${plan.stand}|${plan.day}|${b.x},${b.z},${b.rot}` : '';
      if (key === shown) return false;
      shown = key;
      drop();
      const g = key && plan ? instruments(m, plan) : null;
      if (g) {
        mesh = new Mesh(g, ctx.material);
        // The band's instruments cast nothing; V2B: a static layer opts out of the renderer's
        // casting override too, or the shadow pass turns it back on.
        mesh.castShadow = false;
        mesh.userData.noCast = true;
        mesh.receiveShadow = true;
        ctx.scene.add(mesh);
      }
      ctx.invalidate();
      return true;
    },
    dispose() {
      off?.();
      off = null;
      drop();
      ctx = null;
    },
  };
}
