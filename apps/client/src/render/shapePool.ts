// Many shapes, one draw. A wood is forty kinds of tree (seven species, their grown shapes, their young
// ones and their veterans), and a draw call each, twice with their shadows, is a fifth of a frame's
// budget for something that is a few dozen triangles a tree. Here the vertices of every kind lie in one
// texture, a row a kind; an instance carries the number of its row, and the vertex shader reads its
// vertex from there instead of from attributes. So however many kinds are in view, they are one draw.
//
// The rows are as long as the longest kind drawn so far; a shorter one is padded with vertices that all
// lie at one point, which draw nothing. A row is built when a kind is first asked for.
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

/** The attributes a pooled geometry must have, texel by texel: a vector and the number beside it. */
const LAYOUT = [
  ['position', 'dab'],
  ['normal', 'surface'],
  ['color', 'tkind'],
] as const;

/** An instance's row, the attribute `POOL_GLSL` reads it from. */
export const POOL_ROW = 'aRow';

export class ShapePool {
  readonly texture: DataTexture;
  /** What the instanced mesh draws: as many vertices as the longest row, with nothing in them. */
  readonly geometry = new BufferGeometry();
  private readonly data: Float32Array;
  private readonly built = new Set<number>();
  private longest = 0;

  constructor(
    readonly rows: number,
    /** A kind's geometry (disposed once it is copied). */
    private readonly make: (row: number) => BufferGeometry,
    readonly room = POOL_ROOM,
  ) {
    this.data = new Float32Array(room * TEXELS * rows * 4);
    this.texture = new DataTexture(this.data, room * TEXELS, rows, RGBAFormat, FloatType);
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

  /** Makes sure a kind's row is there; returns its number. */
  row(kind: number): number {
    if (!this.built.has(kind)) {
      this.built.add(kind);
      this.write(kind);
    }
    return kind;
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
    const start = kind * this.room * TEXELS * 4;
    this.data.fill(0, start, start + this.room * TEXELS * 4);
    const one = (name: string, v: number, k: number): number => {
      const a = g.getAttribute(name);
      return a ? a.getComponent(v, k) : 0;
    };
    for (let v = 0; v < n; v++) {
      const at = start + v * TEXELS * 4;
      LAYOUT.forEach(([vector, scalar], t) => {
        for (let k = 0; k < 3; k++) this.data[at + t * 4 + k] = one(vector, v, k);
        this.data[at + t * 4 + 3] = one(scalar, v, 0);
      });
      for (let k = 0; k < 4; k++) {
        this.data[at + 12 + k] = one('card', v, k);
        this.data[at + 16 + k] = one('lobe', v, k);
      }
    }
    g.dispose();
    this.longest = Math.max(this.longest, n);
    this.geometry.setDrawRange(0, this.longest);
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
  int row = int(${POOL_ROW} + 0.5);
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
