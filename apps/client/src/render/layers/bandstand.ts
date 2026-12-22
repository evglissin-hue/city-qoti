// The bandstand's program, drawn and heard. The plan is render/bandstand.ts; the agents layer
// draws the players and the listeners through the pose provider (bandstandPoses.ts). This layer puts
// the three instruments on the deck while the band plays (the festival's band props, held before
// each player) and publishes the tune as a live music spot: within about twenty tiles the
// soundtrack gives way to it, as it does to the barn dance. A missing recording is no spot at all.
// On a band night the stand is lit for its evening set: a lantern hung in every other bay, burning
// the light of its place (candles, or gas in a gas-lit district), and their pool on the light map.
import { bandProps, LAMP_COLORS, LAMP_LIT_GLOW, LIGHT_GLOW, mixHex, palette, ShapeBuilder } from '@qoti/art';
import type { Era } from '@qoti/content';
import { type Rot4 } from '@qoti/sim';
import { Mesh } from 'three';
import type { Mirror } from '../../state/mirror';
import { BAND_RANGE, bandPlaying, DECK, PLAYER_SPOTS, setBandSeason, type BandPlan } from '../bandstand';
import { bandNow, bandPlanOf } from '../bandstandPoses';
import { buildingMatrix, standLevel } from '../kitGeometry';
import type { LightDisc } from '../lightMap';
import { lampEraAt, lampTown } from '../lighting';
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

/** The light-map source of a band night's lanterns. */
export const BAND_LIGHT_SOURCE = 'band-night';
/** A band night's lanterns hang in every other bay, this far from the deck's middle and this high (kit-local). */
const LANTERN_AT = 0.86;
const LANTERN_Y = 0.98;
const LANTERN_GLASS: Readonly<Record<Era, number>> = {
  old: palette.lantern,
  steam: palette.lampGas,
  bright: palette.lampElectric,
};

/** Whether the stand is lit at `tick`: a band night's evening, from the plan's turn to the set's end. */
export function bandLit(plan: BandPlan | null, tick: number): boolean {
  return !!plan && plan.night && plan.stand !== null && tick < plan.to;
}

/** The pool a lit bandstand throws: one disc under the roof, the color of the light it burns. */
export function bandLight(plan: BandPlan, era: Era): LightDisc[] {
  return [{ x: plan.x, z: plan.z, radius: 4.4, color: LAMP_COLORS[era], intensity: 1.15 }];
}

/** The era of the light a bandstand burns: its place's (a district's, else the valley's). */
function standEra(m: Mirror, plan: BandPlan): Era {
  return lampEraAt(lampTown(m, m.tick.value), Math.floor(plan.x), Math.floor(plan.z));
}

/**
 * What the layer adds to the stand for a plan, in world space: the instruments while the band plays
 * (players' spots turned back to kit space) and a band night's lanterns while it is lit.
 */
function dressing(m: Mirror, plan: BandPlan, playing: boolean, lit: Era | null): Mesh['geometry'] | null {
  const b = plan.stand !== null ? m.buildings.get(plan.stand) : undefined;
  if (!b || (!playing && !lit)) return null;
  const s = new ShapeBuilder('high');
  // Kit-local: the deck's middle with the three spots across it, facing the steps (+z).
  if (playing)
    bandProps(
      s,
      PLAYER_SPOTS.map(([dx, dz]) => [DECK.x + dx, DECK.z + dz] as const),
      DECK.y + HELD,
    );
  if (lit) {
    const glass = mixHex(LANTERN_GLASS[lit]!, 0xfff1c8, 0.25);
    for (let i = 0; i < 8; i += 2) {
      // Between two posts (the posts stand at the eighths plus a sixteenth of a turn).
      const a = ((i + 1) / 8) * Math.PI * 2;
      const x = DECK.x + Math.cos(a) * LANTERN_AT;
      const z = DECK.z + Math.sin(a) * LANTERN_AT;
      s.glow(0);
      s.box(x - 0.006, LANTERN_Y + 0.05, z - 0.006, x + 0.006, 1.17, z + 0.006, palette.darkWood);
      s.box(
        x - 0.045,
        LANTERN_Y + 0.04,
        z - 0.045,
        x + 0.045,
        LANTERN_Y + 0.055,
        z + 0.045,
        palette.darkWood,
      );
      s.glow(LAMP_LIT_GLOW + LIGHT_GLOW[lit]);
      s.box(x - 0.036, LANTERN_Y - 0.045, z - 0.036, x + 0.036, LANTERN_Y + 0.04, z + 0.036, glass);
      s.glow(0);
    }
  }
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
      const playing = !!plan && !!b && bandPlaying(plan, tick);
      const lit = plan && b && bandLit(plan, tick) ? standEra(m, plan) : null;
      const key =
        plan && b && (playing || lit)
          ? `${plan.stand}|${plan.day}|${b.x},${b.z},${b.rot}|${playing ? 1 : 0}|${lit ?? ''}`
          : '';
      if (key === shown) return false;
      shown = key;
      drop();
      if (plan && lit) ctx.env?.lightWriter.set(BAND_LIGHT_SOURCE, bandLight(plan, lit));
      else ctx.env?.lightWriter.clear(BAND_LIGHT_SOURCE);
      const g = key && plan ? dressing(m, plan, playing, lit) : null;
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
      ctx?.env?.lightWriter.clear(BAND_LIGHT_SOURCE);
      ctx = null;
    },
  };
}
