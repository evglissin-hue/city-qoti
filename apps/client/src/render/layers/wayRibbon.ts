// The way of this evening's walk while it is being laid (docs/spec/23-two-at-the-table.md, 3): a ribbon of
// lamplight along the streets it will take, running on from the last point as either of you puts one down,
// with a lantern's glow at each point in the color of whoever put it there, and a ring at the seat it ends
// on. Both screens draw it from the same walk.
import {
  AdditiveBlending,
  BufferGeometry,
  CanvasTexture,
  Color,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  ShaderMaterial,
} from 'three';
import { StrollPath, type OnPath } from '../strollPath';
import { groundY } from '../surface';
import type { LayerContext, RenderLayer } from './types';

/** Half the ribbon's width, and how far over the ground it lies (tiles). */
const HALF = 0.17;
const OVER = 0.035;
/** Rows of it to a tile. */
const ROWS = 4;
/** Tiles a second it runs on along a way just laid. */
const RUNS = 46;

const VERTEX = /* glsl */ `
  attribute float along;
  attribute float across;
  varying float vAlong;
  varying float vAcross;
  void main() {
    vAlong = along;
    vAcross = across;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uTo;
  uniform float uNight;
  varying float vAlong;
  varying float vAcross;
  void main() {
    float edge = 1.0 - smoothstep(0.25, 1.0, abs(vAcross));
    float core = 1.0 - smoothstep(0.0, 0.42, abs(vAcross));
    // Lamplight goes along it at a stroll, the way one will walk.
    float beat = 0.5 + 0.5 * cos((vAlong * 0.55 - uTime * 0.7) * 6.2831853 * 0.5);
    float shown = 1.0 - smoothstep(uTo - 2.0, uTo, vAlong);
    float a = (edge * 0.34 + core * (0.3 + 0.5 * beat * beat)) * shown;
    vec3 c = mix(vec3(1.0, 0.66, 0.2), vec3(1.0, 0.9, 0.62), core * (0.4 + 0.6 * beat));
    gl_FragColor = vec4(c * mix(1.0, 0.8, uNight), a);
    #include <colorspace_fragment>
  }
`;

/** The ribbon's shape along a line: a strip that lies on the ground as the ground lies. */
export function ribbonGeometry(line: StrollPath, ground: (x: number, z: number) => number): BufferGeometry {
  const rows = Math.max(1, Math.round(line.end * ROWS));
  const position: number[] = [];
  const along: number[] = [];
  const across: number[] = [];
  const index: number[] = [];
  const at: OnPath = { x: 0, z: 0, heading: 0 };
  for (let i = 0; i <= rows; i++) {
    const s = (i / rows) * line.end;
    for (const side of [-1, 1]) {
      line.beside(s, side * HALF, at);
      position.push(at.x, ground(at.x, at.z) + OVER, at.z);
      along.push(s);
      across.push(side);
    }
    if (i < rows) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setAttribute('along', new Float32BufferAttribute(along, 1));
  g.setAttribute('across', new Float32BufferAttribute(across, 1));
  g.setIndex(index);
  return g;
}

function dotTexture(ring: boolean): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  if (g) {
    const soft = g.createRadialGradient(64, 64, 6, 64, 64, 63);
    soft.addColorStop(0, 'rgba(255,255,255,0.55)');
    soft.addColorStop(0.45, 'rgba(255,255,255,0.28)');
    soft.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = soft;
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = 'rgba(255,255,255,0.95)';
    g.lineWidth = ring ? 5 : 7;
    g.beginPath();
    g.arc(64, 64, ring ? 46 : 25, 0, Math.PI * 2);
    g.stroke();
    if (!ring) {
      g.fillStyle = 'rgba(255,255,255,0.95)';
      g.beginPath();
      g.arc(64, 64, 11, 0, Math.PI * 2);
      g.fill();
    }
  }
  return new CanvasTexture(c);
}

export function wayRibbonLayer(): RenderLayer {
  let ctx: LayerContext | null = null;
  let ribbon: Mesh | null = null;
  let dots: Mesh[] = [];
  let key = '';
  let clock = 0;
  let to = 0;
  let length = 0;
  /** What of the way was there before the last point, so that only the new part runs on. */
  let had: readonly number[] = [];
  const quad = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const material = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { uTime: { value: 0 }, uTo: { value: 0 }, uNight: { value: 0 } },
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  let dot: CanvasTexture | null = null;
  let ring: CanvasTexture | null = null;

  function clear(): void {
    if (ribbon) {
      ctx?.scene.remove(ribbon);
      ribbon.geometry.dispose();
      ribbon = null;
    }
    for (const d of dots) {
      ctx?.scene.remove(d);
      (d.material as MeshBasicMaterial).dispose();
    }
    dots = [];
  }

  function mark(tile: number, color: number, size: number, map: CanvasTexture): void {
    const x = (tile % 192) + 0.5;
    const z = Math.floor(tile / 192) + 0.5;
    const d = new Mesh(
      quad,
      new MeshBasicMaterial({
        map,
        color: new Color(color),
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      }),
    );
    d.position.set(x, groundY(ctx!.mirror, x, z) + OVER + 0.01, z);
    d.scale.setScalar(size);
    d.renderOrder = 5;
    d.userData.noCast = true;
    ctx!.scene.add(d);
    dots.push(d);
  }

  function lay(): boolean {
    const m = ctx!.mirror;
    const w = m.walk.value?.now;
    const laid = w && w.stage === 'way' && w.points.length > 0 ? w : null;
    const next = laid
      ? `${laid.way.join(',')}|${laid.points.map((p) => `${p.tile}.${p.seat}`).join(',')}|${laid.seat ?? ''}`
      : '';
    if (next === key) return false;
    key = next;
    clear();
    if (!laid) {
      had = [];
      to = 0;
      return true;
    }
    if (laid.way.length > 1) {
      let same = 0;
      while (same < had.length && same < laid.way.length && had[same] === laid.way[same]) same++;
      to = Math.min(to, Math.max(0, same - 1));
      had = laid.way;
      const line = new StrollPath(laid.way);
      length = line.end;
      ribbon = new Mesh(
        ribbonGeometry(line, (x, z) => groundY(m, x, z)),
        material,
      );
      ribbon.renderOrder = 4;
      ribbon.frustumCulled = false;
      ribbon.userData.noCast = true;
      ctx!.scene.add(ribbon);
    }
    const seats = m.seats.value;
    for (const p of laid.points)
      mark(p.tile, seats.find((s) => s.seat === p.seat)?.color ?? 0xffc46e, 1.5, dot!);
    const seat = laid.seat === undefined ? undefined : m.decor.get(laid.seat);
    if (seat) mark(Math.floor(seat.fz / 256) * 192 + Math.floor(seat.fx / 256), 0xffd890, 2.3, ring!);
    return true;
  }

  return {
    id: 'way-ribbon',
    motion: 'moving',
    init(c) {
      ctx = c;
      dot = dotTexture(false);
      ring = dotTexture(true);
    },
    update() {},
    frame(dt) {
      if (!ctx) return false;
      const changed = lay();
      if (!key) return changed;
      clock += dt;
      to = Math.min(length + 2, to + dt * RUNS);
      material.uniforms.uTime!.value = clock;
      material.uniforms.uTo!.value = to;
      material.uniforms.uNight!.value = ctx.env?.night.value ?? 0;
      return true;
    },
    dispose() {
      clear();
      quad.dispose();
      material.dispose();
      dot?.dispose();
      ring?.dispose();
      ctx = null;
    },
  };
}
