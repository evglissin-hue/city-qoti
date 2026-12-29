// Things that take a while to make, made in steps. A beast's near make is thousands of points found on a form by feeling
// for its skin: tens of milliseconds, which is a dropped frame or three if it is all done the moment the beast comes near.
// So whatever is made this way is written as a generator that stops for breath (`yield`) every few hundred points, and
// whoever has a moment to spare may take it a step further (the client's render/ahead.ts does, once the town is on the
// screen). Whoever needs the thing now asks for it as ever and gets it: what is left of its steps is done at once.

/** The making of a `T`, a step at a time. */
export type Steps<T> = Generator<void, T, void>;

/** All the steps there are left, one after the other. */
export function finish<T>(steps: Steps<T>): T {
  for (;;) {
    const s = steps.next();
    if (s.done) return s.value;
  }
}

/** One thing being made: made once, however many ask for it and however far it had come when they did. */
export class Making<T = unknown> {
  private steps: Steps<T> | null = null;
  private made: { it: T } | null = null;
  /** Its own steps are being taken now: a thing that needs itself would never be done. */
  private busy = false;

  constructor(
    readonly name: string,
    private readonly make: () => Steps<T>,
  ) {}

  /** There is nothing left to do: `get` only hands it over. */
  get ready(): boolean {
    return this.made !== null;
  }

  /** Somebody has started on it. */
  get begun(): boolean {
    return this.steps !== null || this.made !== null;
  }

  /** Takes it one step further; true once it is made. */
  step(): boolean {
    if (this.made) return true;
    if (this.busy) throw new Error(`${this.name} is made of itself`);
    this.busy = true;
    try {
      this.steps ??= this.make();
      const s = this.steps.next();
      if (s.done) {
        this.made = { it: s.value };
        this.steps = null;
      }
    } finally {
      this.busy = false;
    }
    return this.made !== null;
  }

  /** The thing itself, whatever is left to do of it done now. */
  get(): T {
    while (!this.step());
    return this.made!.it;
  }

  /** The same for something it is a part of, which stops for breath where this does. */
  *wait(): Steps<T> {
    while (!this.step()) yield;
    return this.made!.it;
  }
}

/** Things of one sort, each made once and kept under its name. */
export class Makings<A extends readonly unknown[], T> {
  private readonly kept = new Map<string, Making<T>>();

  constructor(
    /** What one is called: two askings with one name are for one thing. */
    private readonly nameOf: (...a: A) => string,
    private readonly make: (...a: A) => Steps<T>,
  ) {}

  of(...a: A): Making<T> {
    const name = this.nameOf(...a);
    let m = this.kept.get(name);
    if (!m) this.kept.set(name, (m = new Making(name, () => this.make(...a))));
    return m;
  }

  get(...a: A): T {
    return this.of(...a).get();
  }
}
