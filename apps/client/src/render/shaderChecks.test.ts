import { describe, expect, it, vi } from 'vitest';
import {
  LinkCheck,
  shaderChecks,
  shaderChecksFromUrl,
  type CheckedProgram,
  type LinkStatusGl,
} from './shaderChecks';

/**
 * A context whose programs link unless listed in `failed`; counts what was asked. A failed program's
 * fragment shader has the compile error, as a browser reports it: the link's own log is generic.
 */
function fakeGl(failed: unknown[] = []) {
  const asked = { status: 0, logs: 0 };
  const vertex = { kind: 'vertex' };
  const fragment = { kind: 'fragment' };
  const gl: LinkStatusGl = {
    LINK_STATUS: 0x8b82,
    getProgramParameter(program, pname) {
      expect(pname).toBe(0x8b82);
      asked.status++;
      return !failed.includes(program);
    },
    getProgramInfoLog() {
      asked.logs++;
      return 'Fragment shader is not compiled.\n';
    },
    getAttachedShaders: () => [vertex, fragment] as WebGLShader[],
    getShaderInfoLog(shader) {
      asked.logs++;
      return shader === fragment ? "ERROR: 0:12: 'qWind' : undeclared identifier\n" : '';
    },
  };
  return { gl, asked };
}

const program = (name: string, type = 'MeshLambertMaterial'): CheckedProgram => ({
  name,
  type,
  program: { name },
});

describe('shaderChecksFromUrl', () => {
  it("turns three.js's own check on only with ?debug&shaders", () => {
    expect(shaderChecksFromUrl('?debug&shaders')).toBe(true);
    expect(shaderChecksFromUrl('?debug&quality=low&shaders')).toBe(true);
    expect(shaderChecksFromUrl('?debug')).toBe(false);
    expect(shaderChecksFromUrl('?shaders')).toBe(false);
    expect(shaderChecksFromUrl('')).toBe(false);
  });
});

describe('LinkCheck', () => {
  it('asks each program once and reads no log while every link holds', () => {
    const { gl, asked } = fakeGl();
    const check = new LinkCheck();
    const programs = [program('a'), program('b')];
    expect(check.check(gl, programs)).toEqual([]);
    expect(check.check(gl, programs)).toEqual([]);
    expect(asked).toEqual({ status: 2, logs: 0 });
    // A program made later (a new material) is checked on the next call, the others are not.
    programs.push(program('c'));
    expect(check.check(gl, programs)).toEqual([]);
    expect(asked).toEqual({ status: 3, logs: 0 });
  });

  it("names a program that failed to link, with the link's and the shaders' logs, once", () => {
    const bad = program('stooks', 'ShaderMaterial');
    const { gl, asked } = fakeGl([bad.program]);
    const check = new LinkCheck();
    const first = check.check(gl, [program('a'), bad]);
    expect(first).toHaveLength(1);
    expect(first[0]).toContain('ShaderMaterial stooks');
    expect(first[0]).toContain('Fragment shader is not compiled.');
    expect(first[0]).toContain("'qWind' : undeclared identifier");
    expect(first[0]).toContain('?debug&shaders');
    // The link's log and the two shaders' logs, for the failed program only.
    expect(asked.logs).toBe(3);
    expect(check.check(gl, [program('a'), bad])).toEqual([]);
  });

  it('waits for three to have programs at all', () => {
    const { gl, asked } = fakeGl();
    expect(new LinkCheck().check(gl, null)).toEqual([]);
    expect(asked.status).toBe(0);
  });
});

describe('shaderChecks', () => {
  const renderer = (gl: LinkStatusGl, programs: CheckedProgram[]) => ({
    debug: { checkShaderErrors: true },
    info: { programs },
    getContext: () => gl,
  });

  it("turns three's check off and logs a failed link after the draw", () => {
    const bad = program('reeds');
    const { gl } = fakeGl([bad.program]);
    const r = renderer(gl, [program('a'), bad]);
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const afterDraw = shaderChecks(r, '?debug&quality=low');
      expect(r.debug.checkShaderErrors).toBe(false);
      afterDraw();
      afterDraw();
      expect(logged).toHaveBeenCalledTimes(1);
      expect(String(logged.mock.calls[0]![0])).toContain('reeds');
    } finally {
      logged.mockRestore();
    }
  });

  it("leaves three's full check on with ?debug&shaders, and asks nothing itself", () => {
    const { gl, asked } = fakeGl();
    const r = renderer(gl, [program('a')]);
    shaderChecks(r, '?debug&shaders')();
    expect(r.debug.checkShaderErrors).toBe(true);
    expect(asked.status).toBe(0);
  });
});
