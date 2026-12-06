/**
 * Shader checks without the waits. On each program's first use, three.js's own check
 * (`renderer.debug.checkShaderErrors`) reads the program's log and both shaders' logs and asks for
 * the link status. Each read waits for the GPU process to answer. Where pages share one software GPU
 * (Chrome's SwiftShader, as in the two-seat specs on CI) an answer can wait for the other page's
 * frame to finish, a second or more, so a partner's first frame took over two minutes, most of it
 * in these reads. Three needs one answer per program anyway (its uniforms), and that one stays.
 *
 * So three's check is off unless `?debug&shaders`, and `LinkCheck` still names any program that
 * failed to link. It asks for the link status after the program's first use, when the browser
 * already holds the answer, and reads the logs (the link's and each shader's) only for a program
 * that failed.
 */

/** `?debug&shaders`: three.js's own check and full report (slow where pages share a software GPU). */
export function shaderChecksFromUrl(search: string): boolean {
  const q = new URLSearchParams(search);
  return q.has('debug') && q.has('shaders');
}

/** What `LinkCheck` reads of three's programs (`renderer.info.programs`). */
export interface CheckedProgram {
  readonly name: string;
  readonly type?: string;
  readonly program: unknown;
}

/** What `LinkCheck` asks of the context. */
export interface LinkStatusGl {
  readonly LINK_STATUS: number;
  getProgramParameter(program: WebGLProgram, pname: number): unknown;
  getProgramInfoLog(program: WebGLProgram): string | null;
  getAttachedShaders(program: WebGLProgram): WebGLShader[] | null;
  getShaderInfoLog(shader: WebGLShader): string | null;
}

/** Three's renderer, as far as the checks go. */
export interface CheckedRenderer {
  readonly debug: { checkShaderErrors: boolean };
  readonly info: { readonly programs: readonly CheckedProgram[] | null };
  getContext(): LinkStatusGl;
}

/**
 * Sets `renderer`'s shader checks (three's own only with `?debug&shaders`) and returns what to call
 * after its draws: it logs each program that failed to link, once.
 */
export function shaderChecks(renderer: CheckedRenderer, search: string): () => void {
  const full = shaderChecksFromUrl(search);
  renderer.debug.checkShaderErrors = full;
  if (full) return () => {};
  const links = new LinkCheck();
  return () => {
    for (const message of links.check(renderer.getContext(), renderer.info.programs)) console.error(message);
  };
}

/** Checks each of three's programs once, after its first use, for a failed link. */
export class LinkCheck {
  private readonly seen = new WeakSet<object>();

  /** Checks the programs not seen before; returns one message per program that failed to link. */
  check(gl: LinkStatusGl, programs: readonly CheckedProgram[] | null | undefined): string[] {
    const out: string[] = [];
    if (!programs) return out;
    for (const p of programs) {
      if (this.seen.has(p)) continue;
      this.seen.add(p);
      const program = p.program as WebGLProgram;
      if (gl.getProgramParameter(program, gl.LINK_STATUS) !== false) continue;
      const which = [p.type, p.name].filter(Boolean).join(' ') || 'unnamed';
      // Only for a program that failed: the link's log and each shader's compile log, where the error is.
      const shaders = gl.getAttachedShaders(program) ?? [];
      const logs = [gl.getProgramInfoLog(program), ...shaders.map((sh) => gl.getShaderInfoLog(sh))];
      const log =
        logs
          .map((l) => (l ?? '').trim())
          .filter(Boolean)
          .join(' ') || 'no log';
      out.push(
        `[qoti] a shader program (${which}) failed to link: ${log}. Reload with ?debug&shaders for three.js's full report.`,
      );
    }
    return out;
  }
}
