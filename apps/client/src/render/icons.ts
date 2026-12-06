// Billboard icons: a canvas-drawn atlas and one instanced, camera-facing quad per icon. Used for
// mood and wish bubbles over residents and for building status icons. One draw call per batch.
import { palette } from '@qoti/art';
import {
  CanvasTexture,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  SRGBColorSpace,
  type Scene,
} from 'three';

const CELL = 128;

const css = (hex: number): string => `#${hex.toString(16).padStart(6, '0')}`;

/** Draws one icon into a cell; (0, 0) is the cell's top left, size CELL. */
export type IconPainter = (g: CanvasRenderingContext2D) => void;

function bubble(g: CanvasRenderingContext2D, fill: number = palette.paper): void {
  const c = CELL / 2;
  g.beginPath();
  g.arc(c, c - 6, 46, 0, Math.PI * 2);
  g.moveTo(c - 12, c + 34);
  g.lineTo(c, c + 56);
  g.lineTo(c + 12, c + 34);
  g.closePath();
  g.fillStyle = css(fill);
  g.fill();
  g.lineWidth = 6;
  g.strokeStyle = css(palette.ink);
  g.stroke();
  g.beginPath();
  g.arc(c, c - 6, 43, 0, Math.PI * 2);
  g.fillStyle = css(fill);
  g.fill();
}

function star(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, fill: number): void {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.45;
    g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  g.closePath();
  g.fillStyle = css(fill);
  g.fill();
  g.lineWidth = 4;
  g.lineJoin = 'round';
  g.strokeStyle = css(palette.ink);
  g.stroke();
}

function heart(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, fill: number): void {
  g.beginPath();
  g.moveTo(cx, cy + r * 0.9);
  g.bezierCurveTo(cx - r * 1.4, cy - r * 0.1, cx - r * 0.7, cy - r * 1.1, cx, cy - r * 0.45);
  g.bezierCurveTo(cx + r * 0.7, cy - r * 1.1, cx + r * 1.4, cy - r * 0.1, cx, cy + r * 0.9);
  g.fillStyle = css(fill);
  g.fill();
  g.lineWidth = 4;
  g.strokeStyle = css(palette.ink);
  g.stroke();
}

function cloud(g: CanvasRenderingContext2D, cx: number, cy: number, fill: number): void {
  g.beginPath();
  g.arc(cx - 14, cy, 13, Math.PI * 0.5, Math.PI * 1.5);
  g.arc(cx - 2, cy - 12, 15, Math.PI, Math.PI * 1.9);
  g.arc(cx + 15, cy - 2, 12, Math.PI * 1.4, Math.PI * 0.5);
  g.closePath();
  g.fillStyle = css(fill);
  g.fill();
  g.lineWidth = 4;
  g.strokeStyle = css(palette.ink);
  g.stroke();
}

/** Resident bubbles, in AGENT order: wish, unhappy, sleepy, happy. */
export const BUBBLE_ICONS: IconPainter[] = [
  (g) => {
    bubble(g);
    star(g, CELL / 2, CELL / 2 - 6, 28, palette.mustard);
  },
  (g) => {
    bubble(g, 0xe6e8ea);
    cloud(g, CELL / 2, CELL / 2 - 8, 0x8a96a3);
    g.strokeStyle = css(0x4f7fa8);
    g.lineWidth = 5;
    g.lineCap = 'round';
    for (const dx of [-12, 2, 16]) {
      g.beginPath();
      g.moveTo(CELL / 2 + dx, CELL / 2 + 12);
      g.lineTo(CELL / 2 + dx - 4, CELL / 2 + 22);
      g.stroke();
    }
  },
  (g) => {
    bubble(g, 0xe3e6f2);
    g.fillStyle = css(palette.navy);
    g.font = 'bold 40px Georgia, serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('z', CELL / 2 - 12, CELL / 2);
    g.font = 'bold 28px Georgia, serif';
    g.fillText('z', CELL / 2 + 14, CELL / 2 - 20);
  },
  (g) => {
    bubble(g);
    heart(g, CELL / 2, CELL / 2 - 4, 24, 0xd9534f);
  },
];

/**
 * A status badge: a paper disc with a thin ring in a muted tone (P4C: ochre for a wait, a soft brick
 * for a blocker, never the alarm red), then the symbol.
 */
function badge(
  g: CanvasRenderingContext2D,
  ring: number,
  symbol: (g: CanvasRenderingContext2D) => void,
): void {
  const c = CELL / 2;
  g.beginPath();
  g.arc(c, c, 52, 0, Math.PI * 2);
  g.fillStyle = css(palette.paper);
  g.fill();
  g.lineWidth = 7;
  g.strokeStyle = css(ring);
  g.stroke();
  g.lineWidth = 2;
  g.globalAlpha = 0.6;
  g.strokeStyle = css(palette.ink);
  g.beginPath();
  g.arc(c, c, 56, 0, Math.PI * 2);
  g.stroke();
  g.globalAlpha = 1;
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = css(palette.ink);
  g.fillStyle = css(palette.ink);
  g.lineWidth = 5;
  symbol(g);
  g.restore();
}

function line(g: CanvasRenderingContext2D, pts: [number, number][]): void {
  g.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
  g.stroke();
}

function cross(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  g.save();
  g.strokeStyle = css(palette.brick);
  g.lineWidth = 7;
  line(g, [
    [x - r, y - r],
    [x + r, y + r],
  ]);
  line(g, [
    [x + r, y - r],
    [x - r, y + r],
  ]);
  g.restore();
}

function crate(g: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  g.strokeRect(x - s, y - s * 0.8, s * 2, s * 1.6);
  line(g, [
    [x - s, y],
    [x + s, y],
  ]);
}

/**
 * Building status icons, in BuildingStatus bit order: no workers, missing input, output full, no
 * road, no porters, paused, disrepair, waiting for materials, waiting for builders, no trees, no
 * fields. Waits ring ochre, blockers a soft brick.
 */
export const STATUS_ICONS: IconPainter[] = [
  (g) =>
    badge(g, palette.mustard, (g) => {
      g.beginPath();
      g.arc(64, 46, 13, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.arc(64, 92, 26, Math.PI, 0);
      g.fill();
      cross(g, 88, 84, 10);
    }),
  (g) =>
    badge(g, palette.mustard, (g) => {
      crate(g, 64, 70, 24);
      g.font = 'bold 34px Georgia, serif';
      g.textAlign = 'center';
      g.fillText('?', 64, 50);
    }),
  (g) =>
    badge(g, palette.mustard, (g) => {
      crate(g, 56, 80, 18);
      crate(g, 74, 52, 16);
      line(g, [
        [94, 92],
        [94, 60],
      ]);
      line(g, [
        [84, 70],
        [94, 58],
        [104, 70],
      ]);
    }),
  (g) =>
    badge(g, palette.brick, (g) => {
      g.lineWidth = 7;
      line(g, [
        [40, 100],
        [56, 70],
      ]);
      line(g, [
        [72, 52],
        [84, 28],
      ]);
      line(g, [
        [70, 100],
        [76, 76],
      ]);
      line(g, [
        [84, 54],
        [90, 28],
      ]);
    }),
  (g) =>
    badge(g, palette.mustard, (g) => {
      g.strokeRect(40, 54, 44, 24);
      g.beginPath();
      g.arc(52, 86, 8, 0, Math.PI * 2);
      g.stroke();
      line(g, [
        [84, 60],
        [100, 48],
      ]);
      cross(g, 92, 88, 9);
    }),
  (g) =>
    badge(g, palette.inkSoft, (g) => {
      g.fillRect(48, 40, 12, 48);
      g.fillRect(70, 40, 12, 48);
    }),
  (g) =>
    badge(g, palette.brick, (g) => {
      g.strokeRect(40, 42, 48, 44);
      line(g, [
        [62, 42],
        [56, 58],
        [68, 66],
        [60, 86],
      ]);
    }),
  (g) =>
    badge(g, palette.mustard, (g) => {
      for (let i = 0; i < 3; i++) g.strokeRect(38 + i * 4, 76 - i * 14, 52, 10);
      g.beginPath();
      g.arc(90, 46, 12, 0, Math.PI * 2);
      g.stroke();
      line(g, [
        [90, 40],
        [90, 46],
        [95, 50],
      ]);
    }),
  (g) =>
    badge(g, palette.mustard, (g) => {
      g.lineWidth = 8;
      line(g, [
        [48, 92],
        [76, 52],
      ]);
      g.fillRect(64, 34, 34, 16);
    }),
  (g) =>
    badge(g, palette.mustard, (g) => {
      g.strokeRect(50, 66, 28, 22);
      g.beginPath();
      g.ellipse(64, 66, 14, 5, 0, 0, Math.PI * 2);
      g.stroke();
      cross(g, 90, 46, 9);
    }),
  (g) =>
    badge(g, palette.mustard, (g) => {
      line(g, [
        [60, 96],
        [60, 40],
      ]);
      for (const y of [46, 58, 70]) {
        line(g, [
          [60, y + 6],
          [48, y - 2],
        ]);
        line(g, [
          [60, y + 6],
          [72, y - 2],
        ]);
      }
      cross(g, 92, 84, 9);
    }),
];

/** P6A: the largest count a group's mark spells out; more reads as this with a plus. */
export const COUNT_MAX = 9;

/**
 * P6A: the small counts on a group's mark (2 to 9, then 9+), one cell each, drawn as a paper tab in
 * the upper right of an otherwise clear cell so it sits on the sign's own shoulder when the two share
 * a spot and a size.
 */
export const COUNT_ICONS: IconPainter[] = Array.from({ length: COUNT_MAX }, (_, i) => (g) => {
  const n = i + 2;
  const label = n > COUNT_MAX ? `${COUNT_MAX}+` : String(n);
  const cx = 98;
  const cy = 30;
  const w = label.length > 1 ? 30 : 27;
  g.beginPath();
  g.roundRect(cx - w, cy - 27, w * 2, 54, 27);
  g.fillStyle = css(palette.paper);
  g.fill();
  g.lineWidth = 5;
  g.strokeStyle = css(palette.ink);
  g.globalAlpha = 0.8;
  g.stroke();
  g.globalAlpha = 1;
  g.fillStyle = css(palette.ink);
  g.font = `bold ${label.length > 1 ? 36 : 44}px Georgia, serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(label, cx, cy + 3);
});

/** P6A: the count cell for a group of `n` marks (n at least 2). */
export function countIcon(n: number): number {
  return Math.min(COUNT_MAX + 1, n) - 2;
}

/** Paints icons side by side into one atlas texture. */
export function iconAtlas(icons: IconPainter[]): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = CELL * icons.length;
  canvas.height = CELL;
  const g = canvas.getContext('2d');
  if (g) {
    icons.forEach((paint, i) => {
      g.save();
      g.translate(i * CELL, 0);
      paint(g);
      g.restore();
    });
  }
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const VERTEX = /* glsl */ `
attribute vec3 iPos;
attribute float iIcon;
attribute float iPhase;
attribute float iAlpha;
uniform float uTime;
uniform float uBobAmp;
uniform float uBobSpeed;
uniform float uSize;
uniform float uIcons;
varying vec2 vUv;
varying float vAlpha;
void main() {
  vec4 mv = modelViewMatrix * vec4(iPos, 1.0);
  // Grow a little with distance so icons stay legible when zoomed out.
  float size = uSize * clamp(-mv.z / 30.0, 1.0, 3.0);
  mv.xy += position.xy * size;
  mv.y += sin(uTime * uBobSpeed + iPhase) * uBobAmp * size + size * 0.5;
  gl_Position = projectionMatrix * mv;
  vUv = vec2((uv.x + iIcon) / uIcons, uv.y);
  vAlpha = iAlpha;
}
`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uMap;
uniform float uDim;
uniform float uSoft;
varying vec2 vUv;
varying float vAlpha;
void main() {
  vec4 c = texture2D(uMap, vUv);
  // Hard sprites (bubbles, the Status overlay) cut at 0.35; soft ones (P4C's signs) blend, by their own alpha.
  if (c.a < mix(0.35, 0.02, uSoft)) discard;
  gl_FragColor = vec4(c.rgb * uDim, mix(1.0, c.a * vAlpha, uSoft));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** How a batch of icons looks; the defaults are the hard, quick-bobbing bubbles and status badges. */
export interface IconStyle {
  /** P4C: blend by a per-icon alpha (a fade) in place of cutting the edge. */
  soft?: boolean;
  /** The bob's height, in icon sizes, and its angular speed (radians per second). */
  bobAmp?: number;
  bobSpeed?: number;
}

/** One batch of billboard icons from an atlas. Fill with `push` between `begin` and `end`. */
export class IconSprites {
  readonly mesh: Mesh;
  private readonly geometry = new InstancedBufferGeometry();
  private readonly material: ShaderMaterial;
  private pos: InstancedBufferAttribute;
  private icon: InstancedBufferAttribute;
  private phase: InstancedBufferAttribute;
  private alpha: InstancedBufferAttribute;
  private n = 0;

  constructor(
    scene: Scene,
    private readonly texture: CanvasTexture,
    icons: number,
    size: number,
    capacity = 64,
    style: IconStyle = {},
  ) {
    const plane = new PlaneGeometry(1, 1);
    this.geometry.index = plane.index;
    this.geometry.setAttribute('position', plane.getAttribute('position'));
    this.geometry.setAttribute('uv', plane.getAttribute('uv'));
    this.pos = this.attr(capacity, 3);
    this.icon = this.attr(capacity, 1);
    this.phase = this.attr(capacity, 1);
    this.alpha = this.attr(capacity, 1);
    this.material = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: {
        uMap: { value: texture },
        uTime: { value: 0 },
        uSize: { value: size },
        uIcons: { value: icons },
        uDim: { value: 0.86 },
        uSoft: { value: style.soft ? 1 : 0 },
        uBobAmp: { value: style.bobAmp ?? 0.02 },
        uBobSpeed: { value: style.bobSpeed ?? 2.2 },
      },
      transparent: style.soft === true,
      depthWrite: style.soft !== true,
    });
    this.mesh = new Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 8;
    this.mesh.userData.noCast = true;
    this.geometry.instanceCount = 0;
    scene.add(this.mesh);
  }

  private attr(capacity: number, size: number): InstancedBufferAttribute {
    const a = new InstancedBufferAttribute(new Float32Array(capacity * size), size);
    a.setUsage(DynamicDrawUsage);
    return a;
  }

  private bind(): void {
    this.geometry.setAttribute('iPos', this.pos);
    this.geometry.setAttribute('iIcon', this.icon);
    this.geometry.setAttribute('iPhase', this.phase);
    this.geometry.setAttribute('iAlpha', this.alpha);
  }

  begin(time: number): void {
    this.n = 0;
    (this.material.uniforms.uTime as { value: number }).value = time;
  }

  push(x: number, y: number, z: number, icon: number, phase: number, alpha = 1): void {
    if (this.n >= this.icon.count) {
      const grow = (a: InstancedBufferAttribute): InstancedBufferAttribute => {
        const b = this.attr(a.count * 2, a.itemSize);
        (b.array as Float32Array).set(a.array as Float32Array);
        return b;
      };
      this.pos = grow(this.pos);
      this.icon = grow(this.icon);
      this.phase = grow(this.phase);
      this.alpha = grow(this.alpha);
      this.geometry.dispose();
    }
    const i = this.n++;
    this.pos.setXYZ(i, x, y, z);
    this.icon.setX(i, icon);
    this.phase.setX(i, phase);
    this.alpha.setX(i, alpha);
  }

  end(): void {
    this.bind();
    this.geometry.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    for (const a of [this.pos, this.icon, this.phase, this.alpha]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * a.itemSize);
      a.needsUpdate = true;
    }
  }

  /** Dims icons at night so they do not bloom. */
  setDim(k: number): void {
    (this.material.uniforms.uDim as { value: number }).value = k;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
    this.texture.dispose();
  }
}
