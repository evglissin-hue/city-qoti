// The rig's GLSL, run on the CPU: a small reader of the language, enough for the vertex shaders this package writes
// (scalars, vectors, square matrices, arrays of uniforms, functions, branches, loops, `#ifdef`). For tests, which hold a shader's sums to
// their TypeScript twins and ask where a pose puts a vertex; nothing the game runs.

/** A value: a number or a flag, a vector (2 to 4 numbers), a matrix (9 or 16, a column at a time). */
export type GlslValue = number | boolean | number[];

const HELP = `
const $v = (a) => (Array.isArray(a) ? a.slice() : a);
const $l = (a, b, f) => Array.isArray(a)
  ? (Array.isArray(b) ? a.map((x, i) => f(x, b[i])) : a.map((x) => f(x, b)))
  : Array.isArray(b) ? b.map((y) => f(a, y)) : f(a, b);
const $1 = (a, f) => (Array.isArray(a) ? a.map(f) : f(a));
const $add = (a, b) => $l(a, b, (x, y) => x + y);
const $sub = (a, b) => $l(a, b, (x, y) => x - y);
const $div = (a, b) => $l(a, b, (x, y) => x / y);
const $side = (m) => (m.length === 16 ? 4 : 3);
const $mul = (a, b) => {
  const [p, q] = [Array.isArray(a) && a.length > 4, Array.isArray(b) && b.length > 4];
  if (p && q) {
    const n = $side(a);
    return b.map((_, k) => {
      let s = 0;
      for (let j = 0; j < n; j++) s += a[j * n + (k % n)] * b[Math.floor(k / n) * n + j];
      return s;
    });
  }
  if (p && Array.isArray(b)) {
    const n = $side(a);
    return b.map((_, r) => b.reduce((s, y, j) => s + a[j * n + r] * y, 0));
  }
  return $l(a, b, (x, y) => x * y);
};
const $neg = (a) => $1(a, (x) => -x);
const $eq = (a, b) => (Array.isArray(a) ? a.every((x, i) => x === b[i]) : a === b);
const $at = { x: 0, y: 1, z: 2, w: 3, r: 0, g: 1, b: 2, a: 3 };
const $sw = (a, s) => [...s].map((c) => a[$at[c]]);
const $set = (a, s, v) => { [...s].forEach((c, i) => { a[$at[c]] = v[i]; }); return v; };
const $vec = (n, ...p) => {
  const f = p.flat();
  return f.length === 1 ? Array(n).fill(f[0]) : f.slice(0, n);
};
const vec2 = (...p) => $vec(2, ...p);
const vec3 = (...p) => $vec(3, ...p);
const vec4 = (...p) => $vec(4, ...p);
const mat3 = (...p) => p.length === 1 && p[0].length === 16 ? [0, 1, 2, 4, 5, 6, 8, 9, 10].map((i) => p[0][i]) : p.flat();
const mat4 = (...p) => p.flat();
const float = (x) => +x;
const int = (x) => Math.trunc(x);
const bool = (x) => !!x;
const sin = (a) => $1(a, Math.sin), cos = (a) => $1(a, Math.cos), tan = (a) => $1(a, Math.tan);
const asin = (a) => $1(a, Math.asin), acos = (a) => $1(a, Math.acos);
const atan = (a, b) => (b === undefined ? Math.atan(a) : Math.atan2(a, b));
const exp = (a) => $1(a, Math.exp), log = (a) => $1(a, Math.log), sqrt = (a) => $1(a, Math.sqrt);
const abs = (a) => $1(a, Math.abs), floor = (a) => $1(a, Math.floor), ceil = (a) => $1(a, Math.ceil);
const sign = (a) => $1(a, Math.sign), fract = (a) => $1(a, (x) => x - Math.floor(x));
const min = (a, b) => $l(a, b, Math.min), max = (a, b) => $l(a, b, Math.max);
const pow = (a, b) => $l(a, b, Math.pow), mod = (a, b) => $l(a, b, (x, y) => x - y * Math.floor(x / y));
const step = (e, x) => $l(e, x, (a, b) => (b < a ? 0 : 1));
const clamp = (x, a, b) => min(max(x, a), b);
const mix = (a, b, t) => $add(a, $mul($sub(b, a), t));
const smoothstep = (a, b, x) => { const u = clamp($div($sub(x, a), $sub(b, a)), 0, 1); return $l(u, u, (p) => p * p * (3 - 2 * p)); };
const dot = (a, b) => (Array.isArray(a) ? a.reduce((s, x, i) => s + x * b[i], 0) : a * b);
const length = (a) => Math.sqrt(dot(a, a)), distance = (a, b) => length($sub(a, b));
const normalize = (a) => $div(a, length(a));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const transpose = (m) => { const n = $side(m); return m.map((_, k) => m[(k % n) * n + Math.floor(k / n)]); };
`;

const TYPES = /^(?:void|float|int|bool|vec2|vec3|vec4|mat3|mat4)$/;
const QUALIFIERS = /^(?:const|in|out|inout|highp|mediump|lowp|uniform|attribute|varying)$/;
/** Operators by how tightly they bind. */
const BINARY: Record<string, [number, string | null]> = {
  '||': [1, null],
  '&&': [2, null],
  '==': [3, '$eq'],
  '!=': [3, '!$eq'],
  '<': [4, null],
  '>': [4, null],
  '<=': [4, null],
  '>=': [4, null],
  '+': [5, '$add'],
  '-': [5, '$sub'],
  '*': [6, '$mul'],
  '/': [6, '$div'],
};

/** The text a compiler would see with these names defined (plain `#ifdef`, `#ifndef`, `#if defined(A) && ...`). */
function preprocess(src: string, defines: ReadonlySet<string>): string {
  const on = [true];
  const out: string[] = [];
  for (const line of src
    .replace(/\/\*[^]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '')
    .split('\n')) {
    const m = /^\s*#(\w+)\s*(.*)$/.exec(line);
    const live = on[on.length - 1]!;
    if (!m) {
      if (live) out.push(line);
      continue;
    }
    const [, word, rest] = m as unknown as [string, string, string];
    if (word === 'ifdef') on.push(live && defines.has(rest.trim()));
    else if (word === 'ifndef') on.push(live && !defines.has(rest.trim()));
    else if (word === 'if')
      on.push(
        live &&
          [...rest.matchAll(/(!?)defined\s*\(\s*(\w+)\s*\)/g)].every(
            (d) => defines.has(d[2]!) !== (d[1] === '!'),
          ),
      );
    else if (word === 'else') on[on.length - 1] = on[on.length - 2]! && !live;
    else if (word === 'endif') on.pop();
  }
  return out.join('\n');
}

/** GLSL as JavaScript statements, and the names declared outside any function. */
function translate(src: string): { js: string; globals: string[] } {
  const toks =
    src.match(/\d+(?:\.\d*)?(?:e[-+]?\d+)?|\.\d+|\w+|\+\+|--|[-+*/<>=!]=|&&|\|\||[-+*/<>=!?:;,.(){}[\]]/g) ??
    [];
  let i = 0;
  const peek = (k = 0): string => toks[i + k] ?? '';
  const take = (want?: string): string => {
    const t = toks[i++];
    if (t === undefined || (want !== undefined && t !== want))
      throw new Error(
        `glslRun: ${want ?? 'more'} wanted, ${t} found near "${toks.slice(Math.max(0, i - 12), i + 4).join(' ')}"`,
      );
    return t;
  };
  const args = (): string => {
    const out: string[] = [];
    take('(');
    while (peek() !== ')') {
      out.push(ternary());
      if (peek() === ',') take();
    }
    take(')');
    return out.join(', ');
  };
  const primary = (): string => {
    const t = take();
    if (t === '(') {
      const e = ternary();
      take(')');
      return post(`(${e})`);
    }
    if (t === '-') return `$neg(${unary()})`;
    if (t === '+') return unary();
    if (t === '!') return `!${unary()}`;
    if (/^[\d.]/.test(t)) return String(Number(t));
    return post(peek() === '(' ? `${t}(${args()})` : t);
  };
  const post = (e: string): string => {
    for (;;) {
      if (peek() === '.') {
        take();
        const s = take();
        e = s.length === 1 ? `${e}[$at.${s}]` : `$sw(${e}, '${s}')`;
      } else if (peek() === '[') {
        take();
        e = `${e}[${ternary()}]`;
        take(']');
      } else return e;
    }
  };
  const unary = (): string => primary();
  const binary = (least: number): string => {
    let a = unary();
    for (;;) {
      const op = BINARY[peek()];
      if (!op || op[0] < least) return a;
      const t = take();
      const b = binary(op[0] + 1);
      a = op[1] ? `${op[1]}(${a}, ${b})` : `(${a} ${t} ${b})`;
    }
  };
  function ternary(): string {
    const c = binary(1);
    if (peek() !== '?') return c;
    take();
    const a = ternary();
    take(':');
    return `(${c} ? ${a} : ${ternary()})`;
  }
  /** An assignment, a step or a call, without its semicolon. */
  const simple = (): string => {
    const name = take();
    if (peek() === '(') return `${name}(${args()})`;
    let sw = '';
    if (peek() === '.') {
      take();
      sw = take();
    }
    const at = sw === '' ? name : sw.length === 1 ? `${name}[$at.${sw}]` : `$sw(${name}, '${sw}')`;
    const op = take();
    if (op === '++' || op === '--') return `${at} = ${at} ${op[0]} 1`;
    const e = ternary();
    const f = BINARY[op[0]!]?.[1];
    const v = op === '=' ? `$v(${e})` : `${f}(${at}, ${e})`;
    return sw.length > 1 ? `$set(${name}, '${sw}', ${v})` : `${at} = ${v}`;
  };
  const declare = (): string => {
    while (QUALIFIERS.test(peek())) take();
    const type = take();
    const none = /^vec/.test(type)
      ? `Array(${type[3]}).fill(0)`
      : /^mat/.test(type)
        ? `Array(${Number(type[3]) ** 2}).fill(0)`
        : type === 'bool'
          ? 'false'
          : '0';
    const out: string[] = [];
    do {
      if (peek() === ',') take();
      const name = take();
      let v = ` = ${none}`;
      if (peek() === '[') {
        take();
        v = ` = Array.from({ length: ${ternary()} }, () => ${none})`;
        take(']');
      }
      if (peek() === '=') {
        take();
        v = ` = $v(${ternary()})`;
      }
      out.push(name + v);
    } while (peek() === ',');
    return `let ${out.join(', ')}`;
  };
  const isDeclaration = (): boolean =>
    QUALIFIERS.test(peek()) || (TYPES.test(peek()) && /^[A-Za-z_]/.test(peek(1)));
  const statement = (): string => {
    const t = peek();
    if (t === '{') return block();
    if (t === ';') return take();
    if (t === 'if') {
      take();
      take('(');
      const c = ternary();
      take(')');
      const a = statement();
      if (peek() !== 'else') return `if (${c}) ${a}`;
      take();
      return `if (${c}) ${a} else ${statement()}`;
    }
    if (t === 'for') {
      take();
      take('(');
      const a = isDeclaration() ? declare() : simple();
      take(';');
      const c = ternary();
      take(';');
      const s = simple();
      take(')');
      return `for (${a}; ${c}; ${s}) ${statement()}`;
    }
    if (t === 'return') {
      take();
      const e = peek() === ';' ? '' : ` $v(${ternary()})`;
      take(';');
      return `return${e};`;
    }
    if (t === 'break' || t === 'continue' || t === 'discard') {
      take();
      take(';');
      return t === 'discard' ? `throw new Error('discard');` : `${t};`;
    }
    const s = isDeclaration() ? declare() : simple();
    take(';');
    return `${s};`;
  };
  function block(): string {
    const out: string[] = [];
    take('{');
    while (peek() !== '}') out.push(statement());
    take('}');
    return `{\n${out.join('\n')}\n}`;
  }
  const js: string[] = [];
  const globals: string[] = [];
  while (i < toks.length) {
    let k = 0;
    while (QUALIFIERS.test(peek(k))) k++;
    if (!TYPES.test(peek(k))) throw new Error(`glslRun: a declaration wanted, ${peek(k)} found`);
    if (peek(k + 2) === '(') {
      while (k-- > 0) take();
      take();
      const name = take();
      take('(');
      const params: string[] = [];
      while (peek() !== ')') {
        while (QUALIFIERS.test(peek())) take();
        if (take() === 'void') continue;
        params.push(take());
        if (peek() === ',') take();
      }
      take(')');
      if (peek() === ';') {
        take();
        continue;
      }
      const copies = params.map((p) => `${p} = $v(${p});`).join(' ');
      js.push(`function ${name}(${params.join(', ')}) { ${copies} ${block()} }`);
    } else {
      const d = declare();
      take(';');
      js.push(`${d};`);
      for (const m of d.slice(4).matchAll(/(?:^|, )([A-Za-z_]\w*) = /g)) globals.push(m[1]!);
    }
  }
  return { js: js.join('\n'), globals };
}

/** GLSL ready to run: its functions by name, and its globals (attributes, uniforms, varyings) to be set and read. */
export interface GlslProgram {
  call(name: string, ...args: GlslValue[]): GlslValue;
  set(values: Readonly<Record<string, GlslValue | number[][]>>): void;
  get(name: string): GlslValue;
  /** The same by name: `G` the globals, to be read and written, `F` the functions. */
  G: Record<string, GlslValue | number[][]>;
  F: Record<string, (...args: GlslValue[]) => GlslValue>;
}

/** Reads GLSL (declarations and functions) with these names defined. */
export function runGlsl(src: string, defines: readonly string[] = []): GlslProgram {
  const { js, globals } = translate(preprocess(src, new Set(defines)));
  const setters = globals.map((g) => `${g}: (v) => { ${g} = v; }`).join(', ');
  const getters = globals.map((g) => `${g}: () => ${g}`).join(', ');
  const names = [...js.matchAll(/^function (\w+)\(/gm)].map((m) => m[1]!);
  // This package's own shader text, read for a test: nothing a player supplies.
  const made = new Function(
    `'use strict';\n${HELP}\n${js}\nreturn { fns: { ${names.join(', ')} }, set: { ${setters} }, get: { ${getters} } };`,
  )() as {
    fns: Record<string, (...a: GlslValue[]) => GlslValue>;
    set: Record<string, (v: GlslValue | number[][]) => void>;
    get: Record<string, () => GlslValue>;
  };
  const G: GlslProgram['G'] = {};
  for (const g of globals) Object.defineProperty(G, g, { get: made.get[g]!, set: made.set[g]! });
  return {
    G,
    F: made.fns,
    call: (name, ...args) => made.fns[name]!(...args),
    set: (values) => {
      for (const [k, v] of Object.entries(values)) made.set[k]?.(v);
    },
    get: (name) => made.get[name]!(),
  };
}

/**
 * The vertex program a material makes out of three's own (`text`, with the material's `onBeforeCompile` run on it): what
 * comes before `main`, and of `main` what the material put there itself, as `run()`; three's other chunks are left out.
 * It leaves the drawn place in `transformed` and the drawn normal in `objectNormal`.
 */
export function vertexProgram(text: string, defines: readonly string[] = []): GlslProgram {
  const at = text.indexOf('void main()');
  const head = text.slice(0, at);
  const body = text
    .slice(text.indexOf('{', at) + 1, text.lastIndexOf('}'))
    .replace('#include <beginnormal_vertex>', 'objectNormal = normal;')
    .replace('#include <begin_vertex>', 'transformed = position;');
  const own = (s: string): string =>
    s.replace(/^\s*#include.*$/gm, '').replace(/^\s*#(?:extension|define).*$/gm, '');
  const given = `
attribute vec3 position; attribute vec3 normal; attribute vec3 color; attribute vec4 instanceColor;
uniform mat4 modelMatrix; uniform mat4 instanceMatrix; uniform vec3 cameraPosition;
vec3 transformed; vec3 objectNormal; vec4 vColor;
`;
  const keep = own(body)
    .split('\n')
    .filter((l) => !/\bv(?:Uv|ViewPosition|Normal)\b|mvPosition|gl_Position/.test(l))
    .join('\n');
  return runGlsl(
    `${given}\n${own(head).replace(/^\s*varying vec3 vViewPosition;/m, '')}\nvoid run() {\n${keep}\n}`,
    defines,
  );
}

/** The rig's part of a resident's vertex shader: from its attributes to `qRigNormal`, which the rest of the shader calls. */
export function rigSource(vertexShader: string): string {
  const from = vertexShader.indexOf('attribute float paint;');
  const last = vertexShader.indexOf('vec3 qRigNormal(vec3 n) {');
  const end = vertexShader.indexOf('\n}', last);
  if (from < 0 || last < 0 || end < 0) throw new Error('no rig in this shader');
  return `attribute vec3 position;\n${vertexShader.slice(from, end + 2)}`;
}
