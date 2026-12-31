import type { AsciiProgramStatus, AsciiProgramTelemetry, AsciiShaderKey } from '@/types/ascii';

interface ParallelShaderCompileExt {
  readonly COMPLETION_STATUS_KHR: number;
}

export interface CompiledProgramEntry<TKey extends string, TUniforms> {
  readonly key: TKey;
  readonly program: WebGLProgram;
  readonly uniforms: TUniforms;
  readonly compileMs: number;
}

interface PendingCompile<TKey extends string> {
  readonly key: TKey;
  readonly program: WebGLProgram;
  readonly vs: WebGLShader;
  readonly fs: WebGLShader;
  readonly startedAtMs: number;
  fallbackReadyAtMs: number;
}

interface PoolRecord<TKey extends string, TUniforms> {
  status: AsciiProgramStatus;
  compileMs: number;
  entry: CompiledProgramEntry<TKey, TUniforms> | null;
  pending: PendingCompile<TKey> | null;
  source: string;
}

/**
 * Non-blocking WebGL2 shader compile/link pool using `KHR_parallel_shader_compile`.
 *
 * Guarantees:
 * - `startProgramCompile()` calls ONLY `createShader`, `shaderSource`, `compileShader`,
 *   `createProgram`, `attachShader`, and `linkProgram`.
 * - ZERO `getShaderParameter`, `getProgramParameter(LINK_STATUS)`, `getShaderInfoLog`,
 *   `getUniformLocation`, or `useProgram` calls occur until `COMPLETION_STATUS_KHR === true`
 *   (or the next `setTimeout(0)` / idle tick when the extension is absent).
 * - Safe under React Strict Mode double-mount `dispose()` and context loss/restore.
 */
export class ParallelShaderPool<TKey extends string, TUniforms> {
  private readonly gl: WebGL2RenderingContext;
  private readonly vsSource: string;
  private readonly resolveUniforms: (
    gl: WebGL2RenderingContext,
    program: WebGLProgram,
  ) => TUniforms;
  private readonly parallelExt: ParallelShaderCompileExt | null;
  private readonly records = new Map<TKey, PoolRecord<TKey, TUniforms>>();
  private readonly queue: TKey[] = [];
  private maxConcurrent = 1;
  private fallbackTimer: number | null = null;
  private disposed = false;

  constructor(
    gl: WebGL2RenderingContext,
    vsSource: string,
    resolveUniforms: (
      gl: WebGL2RenderingContext,
      program: WebGLProgram,
    ) => TUniforms,
  ) {
    this.gl = gl;
    this.vsSource = vsSource;
    this.resolveUniforms = resolveUniforms;
    this.parallelExt = gl.getExtension(
      'KHR_parallel_shader_compile',
    ) as ParallelShaderCompileExt | null;
    // Allow slightly more parallel slots when driver supports async shader compile
    this.maxConcurrent = this.parallelExt ? 2 : 1;
  }

  get hasParallelCompile(): boolean {
    return this.parallelExt !== null;
  }

  register(key: TKey, fsSource: string, enqueue = false): void {
    if (this.disposed) return;
    const existing = this.records.get(key);
    if (existing) {
      if (existing.source === fsSource && existing.status !== 'error') {
        return;
      }
      this.deleteRecordResources(existing);
    }
    this.records.set(key, {
      status: 'queued',
      compileMs: 0,
      entry: null,
      pending: null,
      source: fsSource,
    });
    if (enqueue && !this.queue.includes(key)) {
      this.queue.push(key);
    }
  }

  prioritize(key: TKey): void {
    if (this.disposed) return;
    const rec = this.records.get(key);
    if (!rec || rec.status === 'ready' || rec.status === 'compiling') return;

    const idx = this.queue.indexOf(key);
    if (idx !== -1) {
      this.queue.splice(idx, 1);
    }
    this.queue.unshift(key);

    if (rec.status === 'queued') {
      this.startProgramCompile(key);
    }
  }

  startProgramCompile(key: TKey): void {
    if (this.disposed || this.gl.isContextLost()) return;
    const rec = this.records.get(key);
    if (!rec || rec.status === 'ready' || rec.status === 'compiling') return;

    const gl = this.gl;
    const vs = gl.createShader(gl.VERTEX_SHADER);
    const fs = gl.createShader(gl.FRAGMENT_SHADER);
    const program = gl.createProgram();
    if (!vs || !fs || !program) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      if (program) gl.deleteProgram(program);
      rec.status = 'error';
      return;
    }

    // Remove from pending queue if present
    const qIdx = this.queue.indexOf(key);
    if (qIdx !== -1) this.queue.splice(qIdx, 1);

    // Strictly non-blocking compile & link submission ONLY:
    gl.shaderSource(vs, this.vsSource);
    gl.compileShader(vs);
    gl.shaderSource(fs, rec.source);
    gl.compileShader(fs);
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);

    const now = performance.now();
    rec.status = 'compiling';
    rec.pending = {
      key,
      program,
      vs,
      fs,
      startedAtMs: now,
      // When KHR_parallel_shader_compile is unavailable, defer finalization to next macrotask
      fallbackReadyAtMs: now + 16,
    };

    if (!this.parallelExt && this.fallbackTimer === null) {
      this.fallbackTimer = window.setTimeout(() => {
        this.fallbackTimer = null;
        this.poll();
      }, 0);
    }
  }

  pumpQueue(): void {
    if (this.disposed || this.gl.isContextLost()) return;
    let compilingCount = 0;
    for (const rec of this.records.values()) {
      if (rec.status === 'compiling') compilingCount += 1;
    }
    while (compilingCount < this.maxConcurrent && this.queue.length > 0) {
      const nextKey = this.queue.shift();
      if (!nextKey) break;
      const rec = this.records.get(nextKey);
      if (rec && rec.status === 'queued') {
        this.startProgramCompile(nextKey);
        compilingCount += 1;
      }
    }
  }

  /**
   * Polls in-flight shader compilations once per frame without stalling.
   * Returns keys that transitioned to `'ready'` during this poll.
   */
  poll(): TKey[] {
    if (this.disposed || this.gl.isContextLost()) return [];
    const gl = this.gl;
    const newlyReady: TKey[] = [];
    const now = performance.now();

    for (const [key, rec] of this.records.entries()) {
      if (rec.status !== 'compiling' || !rec.pending) continue;
      const pending = rec.pending;

      let complete = false;
      if (this.parallelExt) {
        complete = Boolean(
          gl.getProgramParameter(
            pending.program,
            this.parallelExt.COMPLETION_STATUS_KHR,
          ),
        );
      } else {
        complete = now >= pending.fallbackReadyAtMs;
      }

      if (!complete) continue;

      const linked = Boolean(
        gl.getProgramParameter(pending.program, gl.LINK_STATUS),
      );
      if (!linked) {
        const vsLog = gl.getShaderInfoLog(pending.vs) ?? '';
        const fsLog = gl.getShaderInfoLog(pending.fs) ?? '';
        const progLog = gl.getProgramInfoLog(pending.program) ?? '';
        console.error(
          `[ParallelShaderPool] Failed to link "${key}":`,
          { progLog, vsLog, fsLog },
        );
        gl.deleteShader(pending.vs);
        gl.deleteShader(pending.fs);
        gl.deleteProgram(pending.program);
        rec.pending = null;
        rec.status = 'error';
        rec.compileMs = Number((now - pending.startedAtMs).toFixed(2));
        continue;
      }

      gl.deleteShader(pending.vs);
      gl.deleteShader(pending.fs);
      const uniforms = this.resolveUniforms(gl, pending.program);
      const compileMs = Number((now - pending.startedAtMs).toFixed(2));
      rec.pending = null;
      rec.compileMs = compileMs;
      rec.status = 'ready';
      rec.entry = {
        key,
        program: pending.program,
        uniforms,
        compileMs,
      };
      newlyReady.push(key);
    }

    return newlyReady;
  }

  getReady(key: TKey): CompiledProgramEntry<TKey, TUniforms> | null {
    return this.records.get(key)?.entry ?? null;
  }

  getStatus(key: TKey): AsciiProgramStatus {
    return this.records.get(key)?.status ?? 'queued';
  }

  getTelemetry(): AsciiProgramTelemetry[] {
    const out: AsciiProgramTelemetry[] = [];
    for (const [key, rec] of this.records.entries()) {
      out.push({
        key: key as unknown as AsciiShaderKey,
        status: rec.status,
        compileMs: rec.compileMs,
      });
    }
    return out;
  }

  private deleteRecordResources(rec: PoolRecord<TKey, TUniforms>): void {
    const gl = this.gl;
    if (!gl.isContextLost()) {
      if (rec.pending) {
        gl.deleteShader(rec.pending.vs);
        gl.deleteShader(rec.pending.fs);
        gl.deleteProgram(rec.pending.program);
      }
      if (rec.entry) {
        gl.deleteProgram(rec.entry.program);
      }
    }
    rec.pending = null;
    rec.entry = null;
    rec.status = 'queued';
    rec.compileMs = 0;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.fallbackTimer !== null) {
      window.clearTimeout(this.fallbackTimer);
      this.fallbackTimer = null;
    }
    this.queue.length = 0;
    for (const rec of this.records.values()) {
      this.deleteRecordResources(rec);
    }
    this.records.clear();
  }
}
