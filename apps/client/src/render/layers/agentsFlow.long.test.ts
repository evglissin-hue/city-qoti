// @vitest-environment happy-dom
// Folk coming home of an evening in the grown village, as the agents layer draws them and the resident shader's own rig
// (glslRun.ts in packages/art) moves them: from one frame to the next nobody's hand, nose or toe leaps, whatever they are
// at (walking, turning, taking a hand, greeting, loading, sitting down), and nobody darts to a new place on the road.
import { readFileSync } from 'node:fs';
import { createResidentMaterial, GAIT_ATTRIBUTE } from '@qoti/art';
import {
  agentFrame,
  applyTurn,
  base64ToBytes,
  buildView,
  createTickCtx,
  deserialize,
  runTick,
  START_HOUR,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
} from '@qoti/sim';
import {
  Matrix4,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  ShaderLib,
  Vector3,
  type InstancedMesh,
} from 'three';
import { expect, it } from 'vitest';
import { rigSource, runGlsl } from '../../../../../packages/art/src/glslRun';
import { FIGURE, RIG } from '../../../../../packages/art/src/rig';
import { readValleyFile } from '../../app/valleyFile';
import { Mirror } from '../../state/mirror';
import { createWorldEnv } from '../env';
import { agentsLayer } from './agents';

/** The grown village's streets, seconds of them, frames to a tick of the sim (a tenth of a second). */
const AT = { x: 125, z: 92, up: 14 };
const HOUR = 18;
const SECONDS = 9;
const FRAMES = 3;
/** The furthest a hand, a nose or a toe goes in a thirtieth of a second, about its owner's own middle (tiles). */
const LEAP = 0.115;
/** The furthest anybody goes in it: three tiles a second, five times a walk. */
const DART = 0.1;

/** A point on the figure at rest: its rig group, its place, its paint. */
const MARKS: readonly (readonly [string, number, [number, number, number], number])[] = [
  ['left hand', RIG.forearmL, [FIGURE.palmX, FIGURE.palm, 0.0015], 2],
  ['right hand', RIG.forearmR, [-FIGURE.palmX, FIGURE.palm, 0.0015], 2],
  ['nose', RIG.head, [0, 0.24, 0.022], 2],
  ['left toe', RIG.shoeL, [FIGURE.hipX, 0.003, 0.02], 0],
  ['right toe', RIG.shoeR, [-FIGURE.hipX, 0.003, 0.02], 0],
];

function residentRig(): ReturnType<typeof runGlsl> {
  const shader = {
    uniforms: {} as Record<string, { value: unknown }>,
    vertexShader: ShaderLib.lambert.vertexShader,
    fragmentShader: ShaderLib.lambert.fragmentShader,
  };
  createResidentMaterial().onBeforeCompile(shader as never, null as never);
  const rig = runGlsl(rigSource(shader.vertexShader));
  const rows = shader.uniforms.uWay!.value as { x: number; y: number; z: number; w: number }[];
  rig.G.uWay = rows.map((v) => [v.x, v.y, v.z, v.w]);
  rig.G.iFur = [0, 0, 0, 0];
  return rig;
}

it(
  'goes from one thing to the next without a leap, a street full of folk on their way home',
  { timeout: 120_000 },
  () => {
    const bytes = readFileSync(`${process.cwd()}/apps/client/src/app/fixtures/grown.qoti`);
    const s = deserialize(base64ToBytes(readValleyFile(new Uint8Array(bytes)).snapshot.data));
    s.time.connected = [0];
    s.guide.over = true;
    const ctx = createTickCtx(s);
    const hour = (): number => ((s.tick + START_HOUR * TICKS_PER_HOUR) % TICKS_PER_DAY) / TICKS_PER_HOUR;
    while (Math.abs(hour() - HOUR) > 1e-6) {
      runTick(s, ctx);
      ctx.events.length = 0;
    }
    ctx.dirty.clear();
    const m = new Mirror();
    m.load(buildView(s));
    const camera = new PerspectiveCamera(90, 1.6, 0.1, 1000);
    camera.position.set(AT.x, AT.up, AT.z);
    camera.up.set(0, 0, -1);
    camera.lookAt(AT.x, 0, AT.z);
    camera.updateMatrixWorld();
    const env = createWorldEnv(camera);
    const scene = new Scene();
    const layer = agentsLayer();
    layer.init({
      scene,
      mirror: m,
      material: new MeshBasicMaterial(),
      invalidate: () => {},
      camera,
      env,
    } as never);

    const { G, F } = residentRig();
    const bodies = new Map<string, boolean>();
    const isBody = (o: InstancedMesh): boolean => {
      let is = bodies.get(o.geometry.uuid);
      if (is === undefined) {
        const groups = o.geometry.getAttribute('rig')?.array as Float32Array | undefined;
        is = !!groups && groups.includes(RIG.forearmL) && groups.includes(RIG.shinL);
        bodies.set(o.geometry.uuid, is);
      }
      return is;
    };
    const at = new Matrix4();
    let last = new Map<number, { root: Vector3; marks: Vector3[]; motion: number }>();
    const leaps: string[] = [];
    const darts: string[] = [];
    let looked = 0;
    let now = 0;
    for (let tick = 0; tick < SECONDS * 10; tick++) {
      applyTurn(s, { t: s.lastTurn + 1, cmds: [] }, ctx);
      const patches = ctx.dirty.collectPatches(s.map);
      const events = ctx.events;
      ctx.events = [];
      layer.update(m.apply({ t: s.lastTurn, tick: s.tick, events, patches } as never));
      m.applyAgents(s.lastTurn, agentFrame(s), now * 1000);
      for (let k = 0; k < FRAMES; k++) {
        now += 0.1 / FRAMES;
        layer.frame!(env.town.step(0.1 / FRAMES, 1, now));
        G.uTime = now;
        const seen: typeof last = new Map();
        for (const o of scene.children as InstancedMesh[]) {
          if (!o.isInstancedMesh || o.count === 0 || !o.geometry.getAttribute(GAIT_ATTRIBUTE) || !isBody(o))
            continue;
          const motion = o.geometry.getAttribute('iMotion').array;
          const gait = o.geometry.getAttribute(GAIT_ATTRIBUTE).array;
          for (let i = 0; i < o.count; i++) {
            G.iMotion = Array.from(motion.slice(i * 4, i * 4 + 4));
            G.iGait = Array.from(gait.slice(i * 4, i * 4 + 4));
            o.getMatrixAt(i, at);
            const root = new Vector3().setFromMatrixPosition(at);
            const marks = MARKS.map(([, group, p, paint]) => {
              G.position = p;
              G.paint = paint;
              G.rig = group;
              F.qRigSetup!();
              const [x, y, z] = F.qRigPoint!(p) as [number, number, number];
              return new Vector3(x, y, z).applyMatrix4(at).sub(root);
            });
            // (Everybody's seed is their own.)
            seen.set(motion[i * 4 + 2]!, { root, marks, motion: motion[i * 4]! });
          }
        }
        // The first two seconds the village comes to life.
        if (now > 2)
          for (const [id, is] of seen) {
            const was = last.get(id);
            if (!was) continue;
            looked++;
            const from = `${was.motion} to ${is.motion} at ${now.toFixed(2)} (${id.toFixed(2)})`;
            is.marks.forEach((p, j) => {
              const far = p.distanceTo(was.marks[j]!);
              if (far > LEAP) leaps.push(`${MARKS[j]![0]} ${far.toFixed(3)}: ${from}`);
            });
            const far = is.root.distanceTo(was.root);
            if (far > DART) darts.push(`${far.toFixed(3)}: ${from}`);
          }
        last = seen;
      }
    }
    expect(looked).toBeGreaterThan(8000);
    expect(leaps).toEqual([]);
    // (Now and then somebody comes out of a scene a step from where the road has them.)
    expect(darts.length, darts.join('\n')).toBeLessThan(4);
  },
);
