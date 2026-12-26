// Runs a piece of the resident shader's GLSL in TypeScript, so a test can ask the rig itself where a vertex goes
// instead of a copy of its sums. It reads the plain subset the rig is written in (scalars, vectors, swizzles, ifs,
// ternaries, functions; no loops, no matrices, `#ifdef`s taken as not defined unless named) and writes JavaScript
// of it. For tests and tools only: nothing the game draws comes this way.

type T = 'float' | 'int' | 'bool' | 'vec2' | 'vec3' | 'vec4' | 'void';
interface Exp {
  code: string;
  type: T;
}
const TYPES: ReadonlySet<string> = new Set(['float', 'int', 'bool', 'vec2', 'vec3', 'vec4', 'void']);
const size = (t: T): number => (t === 'vec2' ? 2 : t === 'vec3' ? 3 : t === 'vec4' ? 4 : 1);
const vec = (n: number): T => (n === 1 ? 'float' : (`vec${n}` as T));
const AT: Readonly<Record<string, number>> = { x: 0, y: 1, z: 2, w: 3, r: 0, g: 1, b: 2, a: 3 };

/** What the generated code calls for vectors and for GLSL's own functions, a number or an array in, the same out. */
type V = number | number[];
const map2 = (a: V, b: V, f: (x: number, y: number) => number): V =>
  typeof a === 'number'
    ? typeof b === 'number'
      ? f(a, b)
      : b.map((y) => f(a, y))
    : typeof b === 'number'
      ? a.map((x) => f(x, b))
      : a.map((x, i) => f(x, b[i]!));
const map1 = (a: V, f: (x: number) => number): V => (typeof a === 'number' ? f(a) : a.map(f));
const step3 = (a: number, b: number, x: number): number => {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
};
const RUN = {
  add: (a: V, b: V) => map2(a, b, (x, y) => x + y),
  sub: (a: V, b: V) => map2(a, b, (x, y) => x - y),
  mul: (a: V, b: V) => map2(a, b, (x, y) => x * y),
  div: (a: V, b: V) => map2(a, b, (x, y) => x / y),
  neg: (a: V) => map1(a, (x) => -x),
  eq: (a: V | boolean, b: V | boolean) =>
    Array.isArray(a) && Array.isArray(b) ? a.every((x, i) => x === b[i]) : a === b,
  cp: (a: V) => (typeof a === 'number' ? a : a.slice()),
  sw: (a: number[], ...k: number[]) => k.map((i) => a[i]!),
  put: (a: number[], k: number[], v: number[]) => {
    k.forEach((i, n) => (a[i] = v[n]!));
    return a;
  },
  make: (n: number, ...p: V[]) => {
    const all = p.flatMap((x) => (typeof x === 'number' ? [x] : x));
    return all.length === 1 ? new Array<number>(n).fill(all[0]!) : all.slice(0, n);
  },
};
/** GLSL's functions: how many scalars-or-vectors in, whether the type out is the widest of them or a plain number. */
const LIB: Readonly<Record<string, { f: (...a: never[]) => unknown; out: 'wide' | 'float' }>> = {
  sin: { f: (a: V) => map1(a, Math.sin), out: 'wide' },
  cos: { f: (a: V) => map1(a, Math.cos), out: 'wide' },
  exp: { f: (a: V) => map1(a, Math.exp), out: 'wide' },
  sqrt: { f: (a: V) => map1(a, Math.sqrt), out: 'wide' },
  abs: { f: (a: V) => map1(a, Math.abs), out: 'wide' },
  sign: { f: (a: V) => map1(a, Math.sign), out: 'wide' },
  floor: { f: (a: V) => map1(a, Math.floor), out: 'wide' },
  fract: { f: (a: V) => map1(a, (x) => x - Math.floor(x)), out: 'wide' },
  mod: { f: (a: V, b: V) => map2(a, b, (x, y) => x - y * Math.floor(x / y)), out: 'wide' },
  min: { f: (a: V, b: V) => map2(a, b, Math.min), out: 'wide' },
  max: { f: (a: V, b: V) => map2(a, b, Math.max), out: 'wide' },
  pow: { f: (a: V, b: V) => map2(a, b, (x, y) => Math.exp(y * Math.log(x))), out: 'wide' },
  step: { f: (a: V, b: V) => map2(a, b, (x, y) => (y < x ? 0 : 1)), out: 'wide' },
  clamp: {
    f: (a: V, lo: V, hi: V) => map2(map2(a, lo, Math.max), hi, Math.min),
    out: 'wide',
  },
  mix: {
    f: (a: V, b: V, t: V) => RUN.add(a, RUN.mul(RUN.sub(b, a), t)),
    out: 'wide',
  },
  smoothstep: {
    f: (a: V, b: V, x: V) =>
      typeof x === 'number'
        ? step3(a as number, b as number, x)
        : x.map((v) => step3(a as number, b as number, v)),
    out: 'wide',
  },
  length: { f: (a: V) => Math.hypot(...(typeof a === 'number' ? [a] : a)), out: 'float' },
  dot: { f: (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i]!, 0), out: 'float' },
  normalize: {
    f: (a: number[]) => {
      const l = Math.hypot(...a);
      return a.map((x) => x / l);
    },
    out: 'wide',
  },
  cross: {
    f: (a: number[], b: number[]) => [
      a[1]! * b[2]! - a[2]! * b[1]!,
      a[2]! * b[0]! - a[0]! * b[2]!,
      a[0]! * b[1]! - a[1]! * b[0]!,
    ],
    out: 'wide',
  },
};

/** Takes out comments and what `#ifdef`s leave out (`defined` names what is defined). */
function preprocess(src: string, defined: ReadonlySet<string>): string {
  const out: string[] = [];
  const on: boolean[] = [];
  for (const raw of src.replace(/\/\*[\s\S]*?\*\//g, '').split('\n')) {
    const line = raw.replace(/\/\/.*$/, '');
    const d = /^\s*#(\w+)\s*(.*)$/.exec(line);
    if (!d) {
      if (on.every(Boolean)) out.push(line);
      continue;
    }
    const names = [...d[2]!.matchAll(/\w+/g)].map((m) => m[0]).filter((n) => n !== 'defined');
    if (d[1] === 'ifdef' || d[1] === 'if') on.push(names.every((n) => defined.has(n)));
    else if (d[1] === 'ifndef') on.push(!defined.has(names[0]!));
    else if (d[1] === 'else') on.push(!on.pop()!);
    else if (d[1] === 'endif') on.pop();
  }
  return out.join('\n');
}

class Reader {
  private readonly tokens: string[];
  private at = 0;
  private readonly globals = new Map<string, T>();
  private readonly functions = new Map<string, { out: T; params: T[] }>();
  private scopes: Map<string, T>[] = [];

  constructor(src: string) {
    this.tokens = [
      ...src.matchAll(/\d+\.\d*(?:e-?\d+)?|\.\d+|\d+|\w+|&&|\|\||[<>=!+\-*/]=|[-+*/<>=!?:;,.(){}[\]]/g),
    ].map((m) => m[0]);
  }

  private peek(n = 0): string {
    return this.tokens[this.at + n] ?? '';
  }
  private take(want?: string): string {
    const t = this.tokens[this.at++] ?? '';
    if (want !== undefined && t !== want)
      throw new Error(
        `wanted ${want}, got ${t} by ${this.tokens.slice(this.at - 12, this.at + 6).join(' ')}`,
      );
    return t;
  }
  private typeOf(name: string): T {
    for (let k = this.scopes.length - 1; k >= 0; k--) {
      const t = this.scopes[k]!.get(name);
      if (t) return t;
    }
    const g = this.globals.get(name);
    if (!g) throw new Error(`nobody declared ${name}`);
    return g;
  }

  /** The whole of it: globals live on `G` (inputs are set there), functions in `F`. */
  program(): string {
    const out: string[] = [];
    while (this.at < this.tokens.length) {
      let global: 'in' | 'const' | '' = '';
      while (
        ['attribute', 'uniform', 'const', 'varying', 'in', 'out', 'highp', 'mediump'].includes(this.peek())
      )
        global = this.take() === 'const' ? 'const' : 'in';
      const type = this.take() as T;
      if (!TYPES.has(type)) throw new Error(`no type: ${type} ${this.peek()}`);
      const name = this.take();
      if (this.peek() === '(') {
        this.take('(');
        const params: { name: string; type: T }[] = [];
        while (this.peek() !== ')') {
          const t = this.take() as T;
          if (t === 'void') break;
          params.push({ type: t, name: this.take() });
          if (this.peek() === ',') this.take();
        }
        this.take(')');
        this.functions.set(name, { out: type, params: params.map((p) => p.type) });
        this.scopes = [new Map(params.map((p) => [p.name, p.type]))];
        // (Vectors go by value: a function may write on what it is given.)
        const copies = params.filter((p) => size(p.type) > 1).map((p) => `${p.name} = ${p.name}.slice();`);
        out.push(
          `F.${name} = (${params.map((p) => p.name).join(', ')}) => { ${copies.join(' ')} ${this.block()} };`,
        );
        this.scopes = [];
        continue;
      }
      let one = name;
      for (;;) {
        this.globals.set(one, type);
        if (this.peek() === '[') {
          // An array of vectors (a uniform table).
          this.take('[');
          this.expression();
          this.take(']');
        } else if (this.peek() === '=') {
          this.take();
          out.push(`G.${one} = ${this.expression().code};`);
        } else if (global === '')
          out.push(`G.${one} = ${size(type) > 1 ? `[${'0,'.repeat(size(type))}]` : 0};`);
        if (this.take() === ';') break;
        one = this.take();
      }
    }
    return out.join('\n');
  }

  private block(): string {
    this.take('{');
    this.scopes.push(new Map());
    const out: string[] = [];
    while (this.peek() !== '}') out.push(this.statement());
    this.take('}');
    this.scopes.pop();
    return out.join('\n');
  }

  private statement(): string {
    const t = this.peek();
    if (t === '{') return `{ ${this.block()} }`;
    if (t === ';') {
      this.take();
      return '';
    }
    if (t === 'return') {
      this.take();
      if (this.peek() === ';') {
        this.take();
        return 'return;';
      }
      const e = this.expression();
      this.take(';');
      return `return ${e.code};`;
    }
    if (t === 'if') {
      this.take();
      this.take('(');
      const c = this.expression();
      this.take(')');
      const yes = this.statement();
      if (this.peek() !== 'else') return `if (${c.code}) { ${yes} }`;
      this.take();
      return `if (${c.code}) { ${yes} } else { ${this.statement()} }`;
    }
    if (t === 'const') this.take();
    if (TYPES.has(this.peek()) && this.peek(1) !== '(') {
      const type = this.take() as T;
      const out: string[] = [];
      for (;;) {
        const name = this.take();
        let value = size(type) > 1 ? `[${'0,'.repeat(size(type))}]` : type === 'bool' ? 'false' : '0';
        if (this.peek() === '=') {
          this.take();
          const e = this.expression();
          value = size(type) > 1 ? `$.cp(${e.code})` : e.code;
        }
        this.scopes[this.scopes.length - 1]!.set(name, type);
        out.push(`let ${name} = ${value};`);
        if (this.take() === ';') break;
      }
      return out.join(' ');
    }
    const e = this.assignment();
    this.take(';');
    return `${e};`;
  }

  private assignment(): string {
    const target = this.postfix();
    const op = this.peek();
    if (!['=', '+=', '-=', '*=', '/='].includes(op)) return target.code;
    this.take();
    const value = this.expression();
    const set = op === '=' ? value : this.binary(op[0]!, target, value);
    // A swizzle written to (`p.xz = ...`), or a whole variable.
    const parts = /^\$\.sw\((.+?), ([\d, ]+)\)$/.exec(target.code);
    if (parts) return `$.put(${parts[1]}, [${parts[2]}], ${set.code})`;
    return `${target.code} = ${size(target.type) > 1 ? `$.cp(${set.code})` : set.code}`;
  }

  private binary(op: string, a: Exp, b: Exp): Exp {
    if (size(a.type) === 1 && size(b.type) === 1)
      return {
        code: `(${a.code} ${op} ${b.code})`,
        type: a.type === 'int' && b.type === 'int' ? 'int' : 'float',
      };
    const f = { '+': 'add', '-': 'sub', '*': 'mul', '/': 'div' }[op]!;
    return { code: `$.${f}(${a.code}, ${b.code})`, type: vec(Math.max(size(a.type), size(b.type))) };
  }

  expression(): Exp {
    const c = this.or();
    if (this.peek() !== '?') return c;
    this.take();
    const a = this.expression();
    this.take(':');
    const b = this.expression();
    return { code: `(${c.code} ? ${a.code} : ${b.code})`, type: a.type };
  }
  private or(): Exp {
    let a = this.and();
    while (this.peek() === '||') {
      this.take();
      a = { code: `(${a.code} || ${this.and().code})`, type: 'bool' };
    }
    return a;
  }
  private and(): Exp {
    let a = this.equal();
    while (this.peek() === '&&') {
      this.take();
      a = { code: `(${a.code} && ${this.equal().code})`, type: 'bool' };
    }
    return a;
  }
  private equal(): Exp {
    let a = this.relation();
    while (this.peek() === '==' || this.peek() === '!=') {
      const not = this.take() === '!=' ? '!' : '';
      a = { code: `(${not}$.eq(${a.code}, ${this.relation().code}))`, type: 'bool' };
    }
    return a;
  }
  private relation(): Exp {
    const a = this.sum();
    if (!['<', '>', '<=', '>='].includes(this.peek())) return a;
    const op = this.take();
    return { code: `(${a.code} ${op} ${this.sum().code})`, type: 'bool' };
  }
  private sum(): Exp {
    let a = this.product();
    while (this.peek() === '+' || this.peek() === '-') a = this.binary(this.take(), a, this.product());
    return a;
  }
  private product(): Exp {
    let a = this.unary();
    while (this.peek() === '*' || this.peek() === '/') a = this.binary(this.take(), a, this.unary());
    return a;
  }
  private unary(): Exp {
    const t = this.peek();
    if (t === '-') {
      this.take();
      const e = this.unary();
      return size(e.type) > 1
        ? { code: `$.neg(${e.code})`, type: e.type }
        : { code: `(-${e.code})`, type: e.type };
    }
    if (t === '!') {
      this.take();
      return { code: `(!${this.unary().code})`, type: 'bool' };
    }
    return this.postfix();
  }

  private args(): Exp[] {
    this.take('(');
    const out: Exp[] = [];
    while (this.peek() !== ')') {
      out.push(this.expression());
      if (this.peek() === ',') this.take();
    }
    this.take(')');
    return out;
  }

  private postfix(): Exp {
    let e: Exp;
    const t = this.take();
    if (t === '(') {
      e = this.expression();
      this.take(')');
    } else if (/^[\d.]/.test(t)) e = { code: String(Number(t)), type: t.includes('.') ? 'float' : 'int' };
    else if (t === 'true' || t === 'false') e = { code: t, type: 'bool' };
    else if (TYPES.has(t)) {
      const a = this.args().map((x) => x.code);
      e =
        t === 'float'
          ? { code: `Number(${a[0]})`, type: 'float' }
          : t === 'int'
            ? { code: `Math.trunc(${a[0]})`, type: 'int' }
            : { code: `$.make(${size(t as T)}, ${a.join(', ')})`, type: t as T };
    } else if (this.peek() === '(') {
      const a = this.args();
      const own = this.functions.get(t);
      const lib = LIB[t];
      if (own) e = { code: `F.${t}(${a.map((x) => x.code).join(', ')})`, type: own.out };
      else if (lib)
        e = {
          code: `L.${t}(${a.map((x) => x.code).join(', ')})`,
          type: lib.out === 'float' ? 'float' : vec(Math.max(...a.map((x) => size(x.type)))),
        };
      else throw new Error(`no function ${t}`);
    } else {
      const local = this.scopes.some((s) => s.has(t));
      e = { code: local ? t : `G.${t}`, type: this.typeOf(t) };
    }
    for (;;) {
      if (this.peek() === '.') {
        this.take();
        const k = [...this.take()].map((c) => AT[c]!);
        e =
          k.length === 1
            ? { code: `${e.code}[${k[0]}]`, type: 'float' }
            : { code: `$.sw(${e.code}, ${k.join(', ')})`, type: vec(k.length) };
      } else if (this.peek() === '[') {
        this.take();
        const i = this.expression();
        this.take(']');
        e = { code: `${e.code}[${i.code}]`, type: e.type };
      } else return e;
    }
  }
}

/** The GLSL as something to call: `G` its globals, attributes and uniforms (set them), `F` its functions. */
export interface GlslModule {
  G: Record<string, number | number[] | number[][]>;
  F: Record<string, (...a: (number | number[])[]) => number | number[]>;
}

export function runGlsl(src: string, defined: Iterable<string> = []): GlslModule {
  const js = new Reader(preprocess(src, new Set(defined))).program();
  const out: GlslModule = { G: {}, F: {} };
  const lib = Object.fromEntries(Object.entries(LIB).map(([k, v]) => [k, v.f]));
  // The repository's own shader text, nothing a player supplies.
  new Function('G', 'F', '$', 'L', js)(out.G, out.F, RUN, lib);
  return out;
}

/** The rig's part of a resident vertex shader: from its attributes to `qRigNormal`, which the rest of the shader calls. */
export function rigSource(vertexShader: string): string {
  const from = vertexShader.indexOf('attribute float paint;');
  const last = vertexShader.indexOf('vec3 qRigNormal(vec3 n) {');
  const end = vertexShader.indexOf('\n}', last);
  if (from < 0 || last < 0 || end < 0) throw new Error('no rig in this shader');
  return `attribute vec3 position;\n${vertexShader.slice(from, end + 2)}`;
}
