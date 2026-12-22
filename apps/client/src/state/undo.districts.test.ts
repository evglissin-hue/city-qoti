import {
  applyTurn,
  buildView,
  createTickCtx,
  createWorld,
  defaultSettings,
  MAP_SIZE,
  type Command,
} from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { Mirror } from './mirror';
import { UndoStack } from './undo';

// Undo for the five district commands, against the real sim (a creative valley draws freely).
function realRig(seed: string) {
  const world = createWorld(seed, defaultSettings());
  const ctx = createTickCtx(world);
  const mirror = new Mirror();
  mirror.load(buildView(world));
  const undo = new UndoStack(0);
  let seq = 0;
  const queue: { seq: number; cmd: Command }[] = [];
  const rejected: { seq: number; reason: string }[] = [];
  const turn = () => {
    const t = { t: world.lastTurn + 1, cmds: queue.splice(0).map((q) => ({ seat: 0 as const, ...q })) };
    undo.sawTurn(t);
    applyTurn(world, t, ctx);
    const update = {
      t: world.lastTurn,
      tick: world.tick,
      events: ctx.events,
      patches: ctx.dirty.collectPatches(world.map),
    };
    ctx.events = [];
    const change = mirror.apply(update);
    for (const r of change.rejections) rejected.push(r);
    undo.observe(change, mirror);
  };
  const raw = (cmd: Command) => {
    queue.push({ seq: ++seq, cmd });
    return seq;
  };
  const submit = (cmd: Command) => {
    const before = undo.prepare(cmd, mirror);
    const s = raw(cmd);
    if (before) undo.submitted(s, cmd, before, mirror.lastTurn.value);
    return s;
  };
  raw({ t: 'sys.seatJoined', seat: 0 });
  turn();
  const at = (x: number, z: number) => mirror.layers.district![z * MAP_SIZE + x]!;
  const run = (cmd: Command) => {
    submit(cmd);
    turn();
  };
  const undoOnce = () => {
    const out = undo.undo(mirror, raw);
    turn();
    return out;
  };
  const row = (id: number) => mirror.districts.value.find((d) => d.id === id);
  return { world, mirror, undo, submit, raw, turn, at, run, undoOnce, row, rejected };
}

const strip = (x0: number, z: number, n: number): [number, number][] =>
  Array.from({ length: n }, (_, i) => [x0 + i, z]);

describe('undo for districts', () => {
  it('a new district is removed again, not left empty, and takes its tiles from others back', () => {
    const r = realRig('undo-district-new');
    r.run({ t: 'district.paint', id: 1, tiles: strip(40, 40, 4) });
    // District 2 is drawn over the last two tiles of district 1.
    r.run({ t: 'district.paint', id: 2, tiles: strip(42, 40, 4) });
    expect(r.mirror.districts.value.map((d) => d.id)).toEqual([1, 2]);
    expect(r.undo.labels()).toEqual(['the new district', 'the new district']);
    expect(r.undoOnce()).toMatchObject({ ok: true, label: 'the new district' });
    expect(r.mirror.districts.value.map((d) => d.id)).toEqual([1]);
    expect([40, 41, 42, 43, 44, 45].map((x) => r.at(x, 40))).toEqual([1, 1, 1, 1, 0, 0]);
    expect(r.undoOnce()).toMatchObject({ ok: true });
    expect(r.mirror.districts.value).toEqual([]);
    expect(r.at(40, 40)).toBe(0);
  });

  it('painting more of a district, and taking tiles out, each undo to what they were', () => {
    const r = realRig('undo-district-edge');
    r.run({ t: 'district.paint', id: 1, tiles: strip(40, 40, 3) });
    r.run({ t: 'district.paint', id: 1, tiles: strip(42, 40, 3) });
    expect(r.undo.labels().at(-1)).toBe("the district's edge");
    expect(r.undoOnce()).toMatchObject({ ok: true, label: "the district's edge" });
    expect([40, 41, 42, 43, 44].map((x) => r.at(x, 40))).toEqual([1, 1, 1, 0, 0]);
    r.run({ t: 'district.paint', id: 0, tiles: strip(39, 40, 3) });
    expect([40, 41, 42].map((x) => r.at(x, 40))).toEqual([0, 0, 1]);
    expect(r.undo.labels().at(-1)).toBe('taking tiles out of the district');
    expect(r.undoOnce()).toMatchObject({ ok: true });
    expect([40, 41, 42].map((x) => r.at(x, 40))).toEqual([1, 1, 1]);
    expect(r.rejected).toEqual([]);
  });

  it('a gesture of several chunks is one undo, and the district is made once', () => {
    const r = realRig('undo-district-chunks');
    const rows: [number, number][][] = [];
    for (let z = 30; z < 33; z++) rows.push(strip(20, z, 150));
    r.undo.groupNext(rows.length, 'the new district');
    for (const tiles of rows) r.submit({ t: 'district.paint', id: 1, tiles });
    r.turn();
    expect(r.row(1)?.tiles).toBe(450);
    expect(r.undo.labels()).toEqual(['the new district']);
    expect(r.undoOnce()).toMatchObject({ ok: true });
    expect(r.rejected).toEqual([]);
    expect(r.mirror.districts.value).toEqual([]);
    expect(r.at(20, 30)).toBe(0);
    expect(r.at(169, 32)).toBe(0);
  });

  it('is not intact once the partner repainted a tile', () => {
    const r = realRig('undo-district-intact');
    r.run({ t: 'district.paint', id: 1, tiles: strip(40, 40, 3) });
    r.raw({ t: 'district.paint', id: 0, tiles: [[41, 40]] });
    r.turn();
    expect(r.undoOnce()).toEqual({ ok: false, reason: 'CHANGED' });
  });

  it('puts a policy back, and is not intact once the partner changed it', () => {
    const r = realRig('undo-district-policy');
    r.run({ t: 'district.paint', id: 1, tiles: strip(40, 40, 3) });
    r.run({ t: 'district.setPolicy', id: 1, policy: 'garden' });
    r.run({ t: 'district.setPolicy', id: 1, policy: 'market' });
    expect(r.undo.labels().at(-1)).toBe("the district's policy");
    expect(r.undoOnce()).toMatchObject({ ok: true });
    expect(r.row(1)?.policy).toBe('garden');
    r.raw({ t: 'district.setPolicy', id: 1, policy: 'mill' });
    r.turn();
    expect(r.undoOnce()).toEqual({ ok: false, reason: 'CHANGED' });
    expect(r.row(1)?.policy).toBe('mill');
  });

  it('puts a style back, and a restyle comes off with it', () => {
    const r = realRig('undo-district-style');
    r.run({ t: 'district.paint', id: 1, tiles: strip(40, 40, 3) });
    r.run({ t: 'district.setStyle', id: 1, style: 'timber' });
    r.run({ t: 'district.setStyle', id: 1, style: 'stone', restyle: true });
    expect(r.undo.labels().slice(-2)).toEqual(["the district's style", 'the restyle']);
    expect(r.undoOnce()).toMatchObject({ ok: true, label: 'the restyle' });
    expect(r.row(1)?.style).toBe('timber');
    expect(r.rejected).toEqual([]);
    expect(r.undoOnce()).toMatchObject({ ok: true, label: "the district's style" });
    expect(r.row(1)?.style).toBeNull();
  });

  it('a restyle under way is picked up again when its replacement is undone', () => {
    const r = realRig('undo-district-restyle-back');
    r.run({ t: 'district.paint', id: 1, tiles: strip(40, 40, 3) });
    r.run({ t: 'district.setStyle', id: 1, style: 'timber', restyle: true });
    r.run({ t: 'district.setStyle', id: 1, style: 'stone' });
    expect(r.row(1)?.restyle).toBeUndefined();
    expect(r.undoOnce()).toMatchObject({ ok: true });
    expect(r.row(1)).toMatchObject({ style: 'timber', restyle: { style: 'timber' } });
  });

  it('a rename goes back, to the generated name when there was no other', () => {
    const r = realRig('undo-district-rename');
    r.run({ t: 'district.paint', id: 1, tiles: strip(40, 40, 3) });
    const generated = r.row(1)!.name;
    r.run({ t: 'district.rename', id: 1, name: 'Market Quarter' });
    r.run({ t: 'district.rename', id: 1, name: 'The Cut' });
    expect(r.undoOnce()).toMatchObject({ ok: true, label: 'the rename' });
    expect(r.row(1)?.name).toBe('Market Quarter');
    r.raw({ t: 'district.rename', id: 1, name: 'Elsewhere' });
    r.turn();
    expect(r.undoOnce()).toEqual({ ok: false, reason: 'CHANGED' });
    expect(generated).toBeTruthy();
  });

  it("undoing a district's first rename asks for the generated name back, with ''", () => {
    const r = realRig('undo-district-first-rename');
    r.run({ t: 'district.paint', id: 1, tiles: strip(60, 40, 2) });
    expect(r.row(1)!.renamedBy).toBeUndefined();
    const generated = r.row(1)!.name;
    r.run({ t: 'district.rename', id: 1, name: 'Quay' });
    expect(r.row(1)).toMatchObject({ name: 'Quay' });
    const sent: Command[] = [];
    const out = r.undo.undo(r.mirror, (cmd) => {
      sent.push(cmd);
      return r.raw(cmd);
    });
    expect(out).toMatchObject({ ok: true, label: 'the rename' });
    expect(sent).toEqual([{ t: 'district.rename', id: 1, name: '' }]);
    r.turn();
    expect(r.rejected).toEqual([]);
    expect(r.row(1)!.name).toBe(generated);
    expect(r.row(1)!.renamedBy).toBeUndefined();
  });

  it('undoing a removal brings back its tiles, name, policy and style', () => {
    const r = realRig('undo-district-remove');
    r.run({ t: 'district.paint', id: 1, tiles: strip(40, 40, 3) });
    r.run({ t: 'district.paint', id: 2, tiles: strip(20, 42, 150) });
    r.run({ t: 'district.paint', id: 2, tiles: strip(20, 43, 150) });
    r.run({ t: 'district.rename', id: 2, name: 'The Cut' });
    r.run({ t: 'district.setPolicy', id: 2, policy: 'mill' });
    r.run({ t: 'district.setStyle', id: 2, style: 'timber', restyle: true });
    r.undo.clear();
    r.run({ t: 'district.remove', id: 2 });
    expect(r.mirror.districts.value.map((d) => d.id)).toEqual([1]);
    expect(r.undo.labels()).toEqual(['removing The Cut']);
    expect(r.undoOnce()).toMatchObject({ ok: true, label: 'removing The Cut' });
    expect(r.rejected).toEqual([]);
    expect(r.row(2)).toMatchObject({
      name: 'The Cut',
      policy: 'mill',
      style: 'timber',
      tiles: 300,
      restyle: { style: 'timber' },
    });
    expect(r.at(169, 43)).toBe(2);
    expect(r.at(41, 40)).toBe(1);
  });

  it('a removal is not intact once the partner drew the id again', () => {
    const r = realRig('undo-district-remove-intact');
    r.run({ t: 'district.paint', id: 1, tiles: strip(40, 40, 3) });
    r.run({ t: 'district.remove', id: 1 });
    r.raw({ t: 'district.paint', id: 1, tiles: strip(60, 60, 2) });
    r.turn();
    expect(r.undoOnce()).toEqual({ ok: false, reason: 'CHANGED' });
  });
});
