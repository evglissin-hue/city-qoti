// Many shapes, one draw. A wood is forty kinds of tree (seven species, their grown shapes, their young
// ones and their veterans), and a draw call each, twice with their shadows, is a fifth of a frame's
// budget for something that is a few dozen triangles a tree. Here the vertices of every kind lie in one
// texture, a row a kind; an instance carries the number of its row, and the vertex shader reads its
// vertex from there instead of from attributes. So however many kinds are in view, they are one draw.
//
// The rows are as long as the longest kind drawn so far; a shorter one is padded with vertices that all
// lie at one point, which draw nothing. A row is built when a kind is first asked for, and only its own part
// of the texture goes to the graphics card then. A row too long for one line of a texture runs on over the
// lines below it.
import {
  BufferGeometry,
  DataTexture,
  Float32BufferAttribute,
  FloatType,
  NearestFilter,
  RGBAFormat,
  type InstancedBufferAttribute,
} from 'three';

/** Texels a vertex takes, and what is in them (`POOL_GLSL` reads them back). */
const TEXELS = 5;
/** Vertices a row has room for, unless the pool is made with another. */
export const POOL_ROOM = 480;
/** The widest line of a pool's texture (texels): well inside what every card takes. */
const WIDEST = 4000;

/** The attributes a pooled geometry must have, texel by texel: a vector and the number beside it. */
const LAYOUT = [
  ['position', 'dab'],
  ['normal', 'surface'],
  ['color', 'tkind'],
] as const;

/** An instance's row, the attribute `POOL_GLSL` reads it from. */
export const POOL_ROW = 'aRow';

/** How a vertex lies in its row: the texels it takes, and what is put in them. */
export interface PoolLayout {
  texels: number;
  pack(g: BufferGeometry, v: number, out: Float32Array, at: number): void;
}

const component = (g: BufferGeometry, name: string, v: number, k: number): number =>
  g.getAttribute(name)?.getComponent(v, k) ?? 0;

/** A tree's vertex and its card (`POOL_GLSL`). */
const LEAFY: PoolLayout = {
  texels: TEXELS,
  pack(g, v, out, at) {
    LAYOUT.forEach(([vector, scalar], t) => {
      for (let k = 0; k < 3; k++) out[at + t * 4 + k] = component(g, vector, v, k);
      out[at + t * 4 + 3] = component(g, scalar, v, 0);
    });
    for (let k = 0; k < 4; k++) {
      out[at + 12 + k] = component(g, 'card', v, k);
      out[at + 16 + k] = component(g, 'lobe', v, k);
    }
  },
};

/** A solid thing's vertex, in two texels (`SOLID_POOL_GLSL`): place and stuff, normal and color. */
export const SOLID: PoolLayout = {
  texels: 2,
  pack(g, v, out, at) {
    for (let k = 0; k < 3; k++) {
      out[at + k] = component(g, 'position', v, k);
      out[at + 4 + k] = component(g, 'normal', v, k);
    }
    out[at + 3] = component(g, 'tkind', v, 0);
    let color = 0;
    for (let k = 0; k < 3; k++)
      color =
        color * 256 + Math.round(255 * Math.sqrt(Math.min(1, Math.max(0, component(g, 'color', v, k)))));
    out[at + 7] = color;
  },
};

export class ShapePool {
  readonly texture: DataTexture;
  /** What the instanced mesh draws: as many vertices as the longest row, with nothing in them. */
  readonly geometry = new BufferGeometry();
  private readonly data: Float32Array;
  private readonly built = new Set<number>();
  private longest = 0;
  /** Lines of the texture a row takes, and numbers in a line. */
  private readonly lines: number;
  private readonly wide: number;

  constructor(
    readonly rows: number,
    /** A kind's geometry (disposed once it is copied). */
    private readonly make: (row: number) => BufferGeometry,
    readonly room = POOL_ROOM,
    private readonly layout: PoolLayout = LEAFY,
  ) {
    const across = Math.min(room, Math.floor(WIDEST / layout.texels));
    this.lines = Math.ceil(room / across);
    this.wide = across * layout.texels * 4;
    this.data = new Float32Array(this.wide * this.lines * rows);
    this.texture = new DataTexture(
      this.data,
      across * layout.texels,
      this.lines * rows,
      RGBAFormat,
      FloatType,
    );
    this.texture.minFilter = NearestFilter;
    this.texture.magFilter = NearestFilter;
    // Three wants the two to be there (it shades flat without a normal); the shader reads neither.
    const none = new Float32BufferAttribute(new Float32Array(room * 3), 3);
    this.geometry.setAttribute('position', none);
    this.geometry.setAttribute('normal', none);
    this.geometry.setDrawRange(0, 0);
  }

  /** The vertices every instance draws. */
  get vertices(): number {
    return this.longest;
  }

  /** Gives the mesh's geometry its instances' rows. */
  bind(rows: InstancedBufferAttribute): void {
    this.geometry.setAttribute(POOL_ROW, rows);
  }

  /** Makes sure a kind's row is there; returns the line it starts on. */
  row(kind: number): number {
    if (!this.built.has(kind)) {
      this.built.add(kind);
      this.write(kind);
    }
    return kind * this.lines;
  }

  /** Writes every row in use again (its kinds have changed shape: the leaves are off). */
  refresh(): void {
    this.longest = 0;
    for (const kind of this.built) this.write(kind);
  }

  private write(kind: number): void {
    const g = this.make(kind);
    const n = g.getAttribute('position').count;
    if (n > this.room) throw new Error(`a pooled shape has ${n} vertices, more than ${this.room}`);
    const span = this.layout.texels * 4;
    const start = kind * this.lines * this.wide;
    this.data.fill(0, start, start + this.lines * this.wide);
    for (let v = 0; v < n; v++) this.layout.pack(g, v, this.data, start + v * span);
    g.dispose();
    this.longest = Math.max(this.longest, n);
    this.geometry.setDrawRange(0, this.longest);
    for (let l = 0; l < this.lines; l++) this.texture.addUpdateRange(start + l * this.wide, this.wide);
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.texture.dispose();
    this.geometry.dispose();
  }
}

/**
 * The reading end, for a vertex shader: declares what the pooled attributes were as plain values and
 * `qPull()`, to be called first thing in `main`. The names three's own chunks read (`position`, `normal`,
 * `color`) are turned to the pulled ones for everything after this.
 */
export const POOL_GLSL = /* glsl */ `
uniform highp sampler2D uPool;
attribute float ${POOL_ROW};
vec3 qPulledPosition;
vec3 qPulledNormal;
vec3 qPulledColor;
vec4 card;
vec4 lobe;
float surface;
float tkind;
float dab;
void qPull() {
  int at = gl_VertexID * ${TEXELS};
  int across = textureSize(uPool, 0).x;
  int row = int(${POOL_ROW} + 0.5) + at / across;
  at %= across;
  vec4 a = texelFetch(uPool, ivec2(at, row), 0);
  vec4 b = texelFetch(uPool, ivec2(at + 1, row), 0);
  vec4 c = texelFetch(uPool, ivec2(at + 2, row), 0);
  card = texelFetch(uPool, ivec2(at + 3, row), 0);
  lobe = texelFetch(uPool, ivec2(at + 4, row), 0);
  qPulledPosition = a.xyz;
  dab = a.w;
  qPulledNormal = b.xyz;
  surface = b.w;
  qPulledColor = c.rgb;
  tkind = c.a;
}
#define position qPulledPosition
#define normal qPulledNormal
#define color qPulledColor
`;

/** The reading end for `SOLID` rows. */
export const SOLID_POOL_GLSL = /* glsl */ `
uniform highp sampler2D uPool;
attribute float ${POOL_ROW};
vec3 qPulledPosition;
vec3 qPulledNormal;
vec3 qPulledColor;
float tkind;
void qPull() {
  int at = gl_VertexID * 2;
  int across = textureSize(uPool, 0).x;
  int row = int(${POOL_ROW} + 0.5) + at / across;
  at %= across;
  vec4 a = texelFetch(uPool, ivec2(at, row), 0);
  vec4 b = texelFetch(uPool, ivec2(at + 1, row), 0);
  qPulledPosition = a.xyz;
  tkind = a.w;
  qPulledNormal = b.xyz;
  vec3 c = vec3(floor(b.w / 65536.0), mod(floor(b.w / 256.0), 256.0), mod(b.w, 256.0)) / 255.0;
  qPulledColor = c * c;
}
#define position qPulledPosition
#define normal qPulledNormal
#define color qPulledColor
`;
