import type { GlyphAtlasResult } from '@/lib/ascii/atlas';
import {
  getTileableNoiseBytes,
  NOISE_TEXTURE_SIZE,
} from '@/lib/ascii/noise-texture';
import { readUnmaskedGpuRenderer } from '@/lib/ascii/quality';
import {
  ParallelShaderPool,
  type CompiledProgramEntry,
} from '@/lib/ascii/shader-pool';
import {
  ASCII_COMPOSITE_FRAGMENT_SHADER,
  ASCII_VERTEX_SHADER,
  buildSceneFragmentShader,
  DEFAULT_FIELD_STEPS,
  type FieldShaderStepConfig,
} from '@/lib/ascii/shaders';
import {
  ASCII_MORPH_IDS,
  type AsciiProgramTelemetry,
  type AsciiShaderKey,
} from '@/types/ascii';

export interface WebGL2FrameParams {
  readonly canvasW: number;
  readonly canvasH: number;
  readonly cols: number;
  readonly rows: number;
  readonly cellW: number;
  readonly cellH: number;
  readonly timeSec: number;
  readonly reducedMotion: boolean;
  readonly opacity: number;
  readonly morphFrom: number;
  readonly morphTo: number;
  readonly morphFromKey: AsciiShaderKey;
  readonly morphToKey: AsciiShaderKey;
  readonly morphProgress: number;
  readonly introActive: boolean;
  readonly letterEdges: readonly number[];
  readonly wormCrawl: number;
  readonly letterReveal: number;
  readonly letterBurp: number;
  readonly crimsonSweep: number;
  readonly blackHole: number;
  readonly bhRise: number;
  readonly whiteHoleBurst: number;
  readonly magnetPull: number;
  readonly pointerX: number;
  readonly pointerY: number;
  readonly pointerVelX: number;
  readonly pointerVelY: number;
  readonly pointerActive: number;
  readonly glyphCount: number;
  readonly hasImage: boolean;
  readonly imageMix: number;
  readonly enableDust: boolean;
  readonly enableScanlines: boolean;
}

interface SceneUniforms {
  readonly uGridSize: WebGLUniformLocation | null;
  readonly uResolution: WebGLUniformLocation | null;
  readonly uTime: WebGLUniformLocation | null;
  readonly uReducedMotion: WebGLUniformLocation | null;
  readonly uZero: WebGLUniformLocation | null;
  readonly uPointer: WebGLUniformLocation | null;
  readonly uPointerVel: WebGLUniformLocation | null;
  readonly uPointerActive: WebGLUniformLocation | null;
  readonly uNoiseTex: WebGLUniformLocation | null;
  readonly uEnableDust: WebGLUniformLocation | null;
  readonly uWordmark: WebGLUniformLocation | null;
  readonly uLetterEdges: WebGLUniformLocation | null;
  readonly uWormCrawl: WebGLUniformLocation | null;
  readonly uLetterReveal: WebGLUniformLocation | null;
  readonly uLetterBurp: WebGLUniformLocation | null;
  readonly uCrimsonSweep: WebGLUniformLocation | null;
  readonly uBlackHole: WebGLUniformLocation | null;
  readonly uBhRise: WebGLUniformLocation | null;
  readonly uWhiteHoleBurst: WebGLUniformLocation | null;
  readonly uMagnetPull: WebGLUniformLocation | null;
}

interface CompositeUniforms {
  readonly uResolution: WebGLUniformLocation | null;
  readonly uCellSize: WebGLUniformLocation | null;
  readonly uGridSize: WebGLUniformLocation | null;
  readonly uOpacity: WebGLUniformLocation | null;
  readonly uTime: WebGLUniformLocation | null;
  readonly uFieldTexFrom: WebGLUniformLocation | null;
  readonly uFieldTexTo: WebGLUniformLocation | null;
  readonly uNoiseTex: WebGLUniformLocation | null;
  readonly uMorphActive: WebGLUniformLocation | null;
  readonly uMorphProgress: WebGLUniformLocation | null;
  readonly uAtlas: WebGLUniformLocation | null;
  readonly uGlyphCount: WebGLUniformLocation | null;
  readonly uAtlasSlot: WebGLUniformLocation | null;
  readonly uAtlasTexSize: WebGLUniformLocation | null;
  readonly uAtlasPad: WebGLUniformLocation | null;
  readonly uEnableScanlines: WebGLUniformLocation | null;
  readonly uImageTex: WebGLUniformLocation | null;
  readonly uHasImage: WebGLUniformLocation | null;
  readonly uImageMix: WebGLUniformLocation | null;
}

const ALL_SCENE_KEYS: readonly AsciiShaderKey[] = [
  'intro',
  ...ASCII_MORPH_IDS,
];

function createTexture(
  gl: WebGL2RenderingContext,
  filter: number,
  wrap: number = gl.CLAMP_TO_EDGE,
): WebGLTexture {
  const tex = gl.createTexture();
  if (!tex) throw new Error('Failed to create WebGL2 texture');
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    1,
    1,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    new Uint8Array([0, 0, 0, 0]),
  );
  return tex;
}

function createNoiseTexture(gl: WebGL2RenderingContext): WebGLTexture {
  const tex = gl.createTexture();
  if (!tex) throw new Error('Failed to create WebGL2 noise texture');
  const bytes = getTileableNoiseBytes();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.R8,
    NOISE_TEXTURE_SIZE,
    NOISE_TEXTURE_SIZE,
    0,
    gl.RED,
    gl.UNSIGNED_BYTE,
    bytes,
  );
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  return tex;
}

function resolveSceneUniforms(
  gl: WebGL2RenderingContext,
  program: WebGLProgram,
): SceneUniforms {
  return {
    uGridSize: gl.getUniformLocation(program, 'uGridSize'),
    uResolution: gl.getUniformLocation(program, 'uResolution'),
    uTime: gl.getUniformLocation(program, 'uTime'),
    uReducedMotion: gl.getUniformLocation(program, 'uReducedMotion'),
    uZero: gl.getUniformLocation(program, 'uZero'),
    uPointer: gl.getUniformLocation(program, 'uPointer'),
    uPointerVel: gl.getUniformLocation(program, 'uPointerVel'),
    uPointerActive: gl.getUniformLocation(program, 'uPointerActive'),
    uNoiseTex: gl.getUniformLocation(program, 'uNoiseTex'),
    uEnableDust: gl.getUniformLocation(program, 'uEnableDust'),
    uWordmark: gl.getUniformLocation(program, 'uWordmark'),
    uLetterEdges: gl.getUniformLocation(program, 'uLetterEdges[0]'),
    uWormCrawl: gl.getUniformLocation(program, 'uWormCrawl'),
    uLetterReveal: gl.getUniformLocation(program, 'uLetterReveal'),
    uLetterBurp: gl.getUniformLocation(program, 'uLetterBurp'),
    uCrimsonSweep: gl.getUniformLocation(program, 'uCrimsonSweep'),
    uBlackHole: gl.getUniformLocation(program, 'uBlackHole'),
    uBhRise: gl.getUniformLocation(program, 'uBhRise'),
    uWhiteHoleBurst: gl.getUniformLocation(program, 'uWhiteHoleBurst'),
    uMagnetPull: gl.getUniformLocation(program, 'uMagnetPull'),
  };
}

function resolveCompositeUniforms(
  gl: WebGL2RenderingContext,
  program: WebGLProgram,
): CompositeUniforms {
  return {
    uResolution: gl.getUniformLocation(program, 'uResolution'),
    uCellSize: gl.getUniformLocation(program, 'uCellSize'),
    uGridSize: gl.getUniformLocation(program, 'uGridSize'),
    uOpacity: gl.getUniformLocation(program, 'uOpacity'),
    uTime: gl.getUniformLocation(program, 'uTime'),
    uFieldTexFrom: gl.getUniformLocation(program, 'uFieldTexFrom'),
    uFieldTexTo: gl.getUniformLocation(program, 'uFieldTexTo'),
    uNoiseTex: gl.getUniformLocation(program, 'uNoiseTex'),
    uMorphActive: gl.getUniformLocation(program, 'uMorphActive'),
    uMorphProgress: gl.getUniformLocation(program, 'uMorphProgress'),
    uAtlas: gl.getUniformLocation(program, 'uAtlas'),
    uGlyphCount: gl.getUniformLocation(program, 'uGlyphCount'),
    uAtlasSlot: gl.getUniformLocation(program, 'uAtlasSlot'),
    uAtlasTexSize: gl.getUniformLocation(program, 'uAtlasTexSize'),
    uAtlasPad: gl.getUniformLocation(program, 'uAtlasPad'),
    uEnableScanlines: gl.getUniformLocation(program, 'uEnableScanlines'),
    uImageTex: gl.getUniformLocation(program, 'uImageTex'),
    uHasImage: gl.getUniformLocation(program, 'uHasImage'),
    uImageMix: gl.getUniformLocation(program, 'uImageMix'),
  };
}

/**
 * Dual-FBO, non-blocking parallel-compiled 2-pass WebGL2 renderer.
 * - Compiles Pass 2 + ONLY the Priority 1 opening program (`intro` or `shield`) at boot.
 * - Compiles remaining morph programs one at a time in the background *after* first draw.
 * - Zero synchronous `LINK_STATUS` blocking on cold loads when `KHR_parallel_shader_compile` is present.
 */
export class AsciiWebGL2Renderer {
  private readonly gl: WebGL2RenderingContext;
  readonly gpuRenderer: string;
  private stepConfig: FieldShaderStepConfig;
  private priorityKey: AsciiShaderKey;

  private scenePool: ParallelShaderPool<AsciiShaderKey, SceneUniforms> | null =
    null;
  private compositePool: ParallelShaderPool<'composite', CompositeUniforms> | null =
    null;
  private backgroundStarted = false;
  private warmedKeys = new Set<AsciiShaderKey>();
  private lastReadyKey: AsciiShaderKey | null = null;
  private _firstDrawDone = false;

  private vao: WebGLVertexArrayObject | null = null;
  private vbo: WebGLBuffer | null = null;

  private fieldFboFrom: WebGLFramebuffer | null = null;
  private fieldTexFrom: WebGLTexture | null = null;
  private fieldFboTo: WebGLFramebuffer | null = null;
  private fieldTexTo: WebGLTexture | null = null;
  private fieldW = 0;
  private fieldH = 0;

  private atlasTex: WebGLTexture | null = null;
  private atlasSlotW = 16;
  private atlasSlotH = 24;
  private atlasTexW = 160;
  private atlasTexH = 24;
  private atlasPad = 2;

  private wordmarkTex: WebGLTexture | null = null;
  private noiseTex: WebGLTexture | null = null;
  private imageTex: WebGLTexture | null = null;
  private letterEdgesBuf = new Float32Array(9);
  private lastEdgesKey = '';
  private clearedWhenHidden = false;
  private disposed = false;

  private constructor(
    gl: WebGL2RenderingContext,
    gpuRenderer: string,
    stepConfig: FieldShaderStepConfig,
    priorityKey: AsciiShaderKey,
  ) {
    this.gl = gl;
    this.gpuRenderer = gpuRenderer;
    this.stepConfig = stepConfig;
    this.priorityKey = priorityKey;
    this.initPipeline();
  }

  get hasParallelCompile(): boolean {
    return this.scenePool?.hasParallelCompile ?? false;
  }

  get compileTimeMs(): number {
    const p1 = this.scenePool?.getReady(this.priorityKey)?.compileMs ?? 0;
    const comp = this.compositePool?.getReady('composite')?.compileMs ?? 0;
    return Number((p1 + comp).toFixed(2));
  }

  get isCompositeReady(): boolean {
    return this.compositePool?.getReady('composite') !== null;
  }

  get isPriorityReady(): boolean {
    return this.scenePool?.getReady(this.priorityKey) !== null;
  }

  get hasFirstDraw(): boolean {
    return this._firstDrawDone;
  }

  static probeContext(canvas: HTMLCanvasElement): {
    gl: WebGL2RenderingContext;
    gpuRenderer: string;
  } | null {
    const gl = canvas.getContext('webgl2', {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: true,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
    });
    if (!gl) return null;
    return {
      gl,
      gpuRenderer: readUnmaskedGpuRenderer(gl),
    };
  }

  static createFromContext(
    gl: WebGL2RenderingContext,
    gpuRenderer: string,
    stepConfig: FieldShaderStepConfig = DEFAULT_FIELD_STEPS,
    priorityKey: AsciiShaderKey = 'shield',
  ): AsciiWebGL2Renderer | null {
    try {
      return new AsciiWebGL2Renderer(gl, gpuRenderer, stepConfig, priorityKey);
    } catch (err) {
      if (process.env.NODE_ENV !== 'production') {
        console.warn('[AsciiWebGL2Renderer] Falling back to Canvas2D:', err);
      }
      return null;
    }
  }

  static create(
    canvas: HTMLCanvasElement,
    stepConfig: FieldShaderStepConfig = DEFAULT_FIELD_STEPS,
    priorityKey: AsciiShaderKey = 'shield',
  ): AsciiWebGL2Renderer | null {
    const probed = AsciiWebGL2Renderer.probeContext(canvas);
    if (!probed) return null;
    return AsciiWebGL2Renderer.createFromContext(
      probed.gl,
      probed.gpuRenderer,
      stepConfig,
      priorityKey,
    );
  }

  private initPipeline(): void {
    const gl = this.gl;

    const vertices = new Float32Array([-1, -1, 3, -1, -1, 3]);
    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    if (!vao || !vbo) {
      throw new Error('Failed to allocate fullscreen geometry');
    }

    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    const fieldFboFrom = gl.createFramebuffer();
    const fieldFboTo = gl.createFramebuffer();
    if (!fieldFboFrom || !fieldFboTo) {
      throw new Error('Failed to create cell framebuffers');
    }

    this.vao = vao;
    this.vbo = vbo;
    this.fieldFboFrom = fieldFboFrom;
    this.fieldTexFrom = createTexture(gl, gl.NEAREST);
    this.fieldFboTo = fieldFboTo;
    this.fieldTexTo = createTexture(gl, gl.NEAREST);
    this.fieldW = 0;
    this.fieldH = 0;

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fieldFboFrom);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      this.fieldTexFrom,
      0,
    );
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fieldFboTo);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      this.fieldTexTo,
      0,
    );
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    this.atlasTex = createTexture(gl, gl.LINEAR);
    this.wordmarkTex = createTexture(gl, gl.LINEAR);
    this.noiseTex = createNoiseTexture(gl);
    this.imageTex = createTexture(gl, gl.LINEAR);

    this.compositePool = new ParallelShaderPool<'composite', CompositeUniforms>(
      gl,
      ASCII_VERTEX_SHADER,
      resolveCompositeUniforms,
    );
    this.compositePool.register('composite', ASCII_COMPOSITE_FRAGMENT_SHADER);
    this.compositePool.startProgramCompile('composite');

    this.scenePool = new ParallelShaderPool<AsciiShaderKey, SceneUniforms>(
      gl,
      ASCII_VERTEX_SHADER,
      resolveSceneUniforms,
    );

    // Register all split programs; kick off ONLY Priority 1 at boot!
    for (const key of ALL_SCENE_KEYS) {
      this.scenePool.register(
        key,
        buildSceneFragmentShader(key, this.stepConfig),
        key !== this.priorityKey,
      );
    }
    this.scenePool.startProgramCompile(this.priorityKey);
    this.backgroundStarted = false;
    this.warmedKeys.clear();
    this.lastReadyKey = null;
    this._firstDrawDone = false;
  }

  startBackgroundCompiles(): void {
    if (this.disposed || this.backgroundStarted) return;
    this.backgroundStarted = true;
    this.scenePool?.pumpQueue();
  }

  pollCompilers(): {
    compositeJustReady: boolean;
    priorityJustReady: boolean;
    newlyReadyScenes: AsciiShaderKey[];
  } {
    if (this.disposed || this.gl.isContextLost()) {
      return {
        compositeJustReady: false,
        priorityJustReady: false,
        newlyReadyScenes: [],
      };
    }
    const compReady = this.compositePool?.poll() ?? [];
    const newlyReadyScenes = this.scenePool?.poll() ?? [];
    if (this.backgroundStarted) {
      this.scenePool?.pumpQueue();
    }
    return {
      compositeJustReady: compReady.includes('composite'),
      priorityJustReady: newlyReadyScenes.includes(this.priorityKey),
      newlyReadyScenes,
    };
  }

  getProgramTelemetry(): AsciiProgramTelemetry[] {
    return this.scenePool?.getTelemetry() ?? [];
  }

  setStepConfig(next: FieldShaderStepConfig): void {
    if (
      this.disposed ||
      this.gl.isContextLost() ||
      (next.crystal === this.stepConfig.crystal &&
        next.terrain === this.stepConfig.terrain &&
        next.nexus === this.stepConfig.nexus)
    ) {
      return;
    }

    this.stepConfig = next;
    if (!this.scenePool) return;
    // Re-register only raymarched SDF programs whose step counts changed
    for (const key of ['shield', 'wave', 'nexus', 'intro'] as const) {
      this.warmedKeys.delete(key);
      this.scenePool.register(
        key,
        buildSceneFragmentShader(key, next),
        true,
      );
    }
    this.scenePool.prioritize(this.lastReadyKey ?? this.priorityKey);
    if (this.backgroundStarted) {
      this.scenePool.pumpQueue();
    }
  }

  private ensureFieldBuffers(cols: number, rows: number): void {
    if (
      !this.fieldTexFrom ||
      !this.fieldTexTo ||
      (this.fieldW === cols && this.fieldH === rows)
    ) {
      return;
    }
    const gl = this.gl;
    this.fieldW = cols;
    this.fieldH = rows;
    for (const tex of [this.fieldTexFrom, this.fieldTexTo]) {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        cols,
        rows,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        null,
      );
    }
  }

  restore(): boolean {
    if (this.disposed) return false;
    try {
      this.scenePool?.dispose();
      this.compositePool?.dispose();
      this.initPipeline();
      this.lastEdgesKey = '';
      this.clearedWhenHidden = false;
      return true;
    } catch {
      return false;
    }
  }

  uploadAtlas(atlas: GlyphAtlasResult): void {
    if (this.disposed || !this.atlasTex) return;
    const gl = this.gl;
    this.atlasSlotW = atlas.slotW;
    this.atlasSlotH = atlas.slotH;
    this.atlasTexW = atlas.canvas.width;
    this.atlasTexH = atlas.canvas.height;
    this.atlasPad = atlas.padPx;

    gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      atlas.canvas,
    );
  }

  uploadWordmark(source: HTMLCanvasElement): void {
    if (this.disposed || !this.wordmarkTex) return;
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.wordmarkTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  }

  uploadImage(source: TexImageSource): void {
    if (this.disposed || !this.imageTex) return;
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.imageTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  }

  private drawScenePass(
    entry: CompiledProgramEntry<AsciiShaderKey, SceneUniforms>,
    targetFbo: WebGLFramebuffer,
    frame: WebGL2FrameParams,
    viewportW: number,
    viewportH: number,
  ): void {
    const gl = this.gl;
    const u = entry.uniforms;

    gl.bindFramebuffer(gl.FRAMEBUFFER, targetFbo);
    gl.viewport(0, 0, viewportW, viewportH);
    gl.disable(gl.BLEND);
    gl.useProgram(entry.program);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.noiseTex);
    if (u.uNoiseTex) gl.uniform1i(u.uNoiseTex, 0);

    if (u.uWordmark) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.wordmarkTex);
      gl.uniform1i(u.uWordmark, 1);
    }

    if (u.uGridSize) gl.uniform2f(u.uGridSize, frame.cols, frame.rows);
    if (u.uResolution) gl.uniform2f(u.uResolution, frame.canvasW, frame.canvasH);
    if (u.uTime) gl.uniform1f(u.uTime, frame.timeSec);
    if (u.uReducedMotion) gl.uniform1f(u.uReducedMotion, frame.reducedMotion ? 1 : 0);
    if (u.uZero) gl.uniform1i(u.uZero, 0);
    if (u.uEnableDust) gl.uniform1f(u.uEnableDust, frame.enableDust ? 1 : 0);
    if (u.uPointer) gl.uniform2f(u.uPointer, frame.pointerX, frame.pointerY);
    if (u.uPointerVel) gl.uniform2f(u.uPointerVel, frame.pointerVelX, frame.pointerVelY);
    if (u.uPointerActive) gl.uniform1f(u.uPointerActive, frame.pointerActive);

    if (entry.key === 'intro') {
      if (u.uLetterEdges) {
        const key = frame.letterEdges.join(',');
        if (key !== this.lastEdgesKey) {
          this.lastEdgesKey = key;
          for (let i = 0; i < 9; i += 1) {
            this.letterEdgesBuf[i] = frame.letterEdges[i] ?? i / 8;
          }
        }
        gl.uniform1fv(u.uLetterEdges, this.letterEdgesBuf);
      }
      if (u.uWormCrawl) gl.uniform1f(u.uWormCrawl, frame.wormCrawl);
      if (u.uLetterReveal) gl.uniform1f(u.uLetterReveal, frame.letterReveal);
      if (u.uLetterBurp) gl.uniform1f(u.uLetterBurp, frame.letterBurp);
      if (u.uCrimsonSweep) gl.uniform1f(u.uCrimsonSweep, frame.crimsonSweep);
      if (u.uBlackHole) gl.uniform1f(u.uBlackHole, frame.blackHole);
      if (u.uBhRise) gl.uniform1f(u.uBhRise, frame.bhRise);
      if (u.uWhiteHoleBurst) gl.uniform1f(u.uWhiteHoleBurst, frame.whiteHoleBurst);
      if (u.uMagnetPull) gl.uniform1f(u.uMagnetPull, frame.magnetPull);
    }

    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.warmedKeys.add(entry.key);
  }

  /**
   * Executes a single 1x1 warm-up draw for a newly ready background program
   * so first scroll into that section has zero lazy-link hitch.
   */
  warmupProgram(key: AsciiShaderKey, frame: WebGL2FrameParams): void {
    if (
      this.disposed ||
      this.gl.isContextLost() ||
      this.warmedKeys.has(key) ||
      !this.vao ||
      !this.fieldFboTo ||
      !this.scenePool
    ) {
      return;
    }
    const entry = this.scenePool.getReady(key);
    if (!entry) return;
    this.gl.bindVertexArray(this.vao);
    this.drawScenePass(entry, this.fieldFboTo, frame, 1, 1);
    this.gl.bindVertexArray(null);
  }

  render(frame: WebGL2FrameParams): boolean {
    if (
      this.disposed ||
      this.gl.isContextLost() ||
      !this.vao ||
      !this.fieldFboFrom ||
      !this.fieldTexFrom ||
      !this.fieldFboTo ||
      !this.fieldTexTo ||
      !this.atlasTex ||
      !this.wordmarkTex ||
      !this.noiseTex ||
      !this.imageTex ||
      !this.compositePool ||
      !this.scenePool
    ) {
      return false;
    }

    const gl = this.gl;
    if (frame.opacity <= 0.001) {
      if (!this.clearedWhenHidden) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, frame.canvasW, frame.canvasH);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        this.clearedWhenHidden = true;
      }
      return false;
    }
    this.clearedWhenHidden = false;

    const compEntry = this.compositePool.getReady('composite');
    if (!compEntry) return false;

    this.ensureFieldBuffers(frame.cols, frame.rows);
    gl.bindVertexArray(this.vao);

    let fromKey: AsciiShaderKey;
    let toKey: AsciiShaderKey;
    let prog = Math.min(1, Math.max(0, frame.morphProgress));

    if (frame.introActive) {
      fromKey = 'intro';
      toKey = 'intro';
      prog = 0;
    } else if (frame.morphFromKey === frame.morphToKey || prog <= 0.001) {
      fromKey = frame.morphFromKey;
      toKey = frame.morphFromKey;
      prog = 0;
    } else if (prog >= 0.999) {
      fromKey = frame.morphToKey;
      toKey = frame.morphToKey;
      prog = 0;
    } else {
      fromKey = frame.morphFromKey;
      toKey = frame.morphToKey;
    }

    let fromEntry = this.scenePool.getReady(fromKey);
    if (!fromEntry) {
      this.scenePool.prioritize(fromKey);
      // Hold last ready program while requested target compiles asynchronously
      fromEntry = this.lastReadyKey
        ? this.scenePool.getReady(this.lastReadyKey)
        : null;
      if (!fromEntry) {
        gl.bindVertexArray(null);
        return false;
      }
    } else {
      this.lastReadyKey = fromKey;
    }

    let morphActive = false;
    let toEntry: CompiledProgramEntry<AsciiShaderKey, SceneUniforms> | null = null;
    if (fromKey !== toKey && prog > 0.001) {
      toEntry = this.scenePool.getReady(toKey);
      if (toEntry) {
        morphActive = true;
      } else {
        this.scenePool.prioritize(toKey);
      }
    }

    // Pass 1: single program when idle or mid-morph phase (zero double-raymarch!)
    if (!morphActive) {
      this.drawScenePass(fromEntry, this.fieldFboFrom, frame, frame.cols, frame.rows);
    } else if (prog < 0.46) {
      this.drawScenePass(fromEntry, this.fieldFboFrom, frame, frame.cols, frame.rows);
    } else if (prog > 0.54 && toEntry) {
      this.drawScenePass(toEntry, this.fieldFboTo, frame, frame.cols, frame.rows);
    }

    // Pass 2: Full-res Bayer-dithered glyph composite + optional dual-FBO morph dispersion
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, frame.canvasW, frame.canvasH);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.useProgram(compEntry.program);
    const cu = compEntry.uniforms;

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.fieldTexFrom);
    if (cu.uFieldTexFrom) gl.uniform1i(cu.uFieldTexFrom, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.fieldTexTo);
    if (cu.uFieldTexTo) gl.uniform1i(cu.uFieldTexTo, 1);

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
    if (cu.uAtlas) gl.uniform1i(cu.uAtlas, 2);

    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this.imageTex);
    if (cu.uImageTex) gl.uniform1i(cu.uImageTex, 3);

    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, this.noiseTex);
    if (cu.uNoiseTex) gl.uniform1i(cu.uNoiseTex, 4);

    if (cu.uResolution) gl.uniform2f(cu.uResolution, frame.canvasW, frame.canvasH);
    if (cu.uCellSize) gl.uniform2f(cu.uCellSize, frame.cellW, frame.cellH);
    if (cu.uGridSize) gl.uniform2f(cu.uGridSize, frame.cols, frame.rows);
    if (cu.uOpacity) gl.uniform1f(cu.uOpacity, frame.opacity);
    if (cu.uTime) gl.uniform1f(cu.uTime, frame.timeSec);
    if (cu.uMorphActive) gl.uniform1f(cu.uMorphActive, morphActive ? 1 : 0);
    if (cu.uMorphProgress) gl.uniform1f(cu.uMorphProgress, prog);
    if (cu.uGlyphCount) gl.uniform1f(cu.uGlyphCount, frame.glyphCount);
    if (cu.uAtlasSlot) gl.uniform2f(cu.uAtlasSlot, this.atlasSlotW, this.atlasSlotH);
    if (cu.uAtlasTexSize) gl.uniform2f(cu.uAtlasTexSize, this.atlasTexW, this.atlasTexH);
    if (cu.uAtlasPad) gl.uniform1f(cu.uAtlasPad, this.atlasPad);
    if (cu.uEnableScanlines) gl.uniform1f(cu.uEnableScanlines, frame.enableScanlines ? 1 : 0);
    if (cu.uHasImage) gl.uniform1f(cu.uHasImage, frame.hasImage ? 1 : 0);
    if (cu.uImageMix) gl.uniform1f(cu.uImageMix, frame.imageMix);

    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    this._firstDrawDone = true;
    return true;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.scenePool?.dispose();
    this.compositePool?.dispose();
    this.scenePool = null;
    this.compositePool = null;
    const gl = this.gl;
    if (!gl.isContextLost()) {
      if (this.atlasTex) gl.deleteTexture(this.atlasTex);
      if (this.wordmarkTex) gl.deleteTexture(this.wordmarkTex);
      if (this.noiseTex) gl.deleteTexture(this.noiseTex);
      if (this.imageTex) gl.deleteTexture(this.imageTex);
      if (this.fieldTexFrom) gl.deleteTexture(this.fieldTexFrom);
      if (this.fieldTexTo) gl.deleteTexture(this.fieldTexTo);
      if (this.fieldFboFrom) gl.deleteFramebuffer(this.fieldFboFrom);
      if (this.fieldFboTo) gl.deleteFramebuffer(this.fieldFboTo);
      if (this.vbo) gl.deleteBuffer(this.vbo);
      if (this.vao) gl.deleteVertexArray(this.vao);
    }
    this.atlasTex = null;
    this.wordmarkTex = null;
    this.noiseTex = null;
    this.imageTex = null;
    this.fieldTexFrom = null;
    this.fieldTexTo = null;
    this.fieldFboFrom = null;
    this.fieldFboTo = null;
    this.vbo = null;
    this.vao = null;
  }
}
