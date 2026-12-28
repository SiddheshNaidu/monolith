import type { GlyphAtlasResult } from '@/lib/ascii/atlas';
import {
  ASCII_COMPOSITE_FRAGMENT_SHADER,
  ASCII_FIELD_FRAGMENT_SHADER,
  ASCII_VERTEX_SHADER,
} from '@/lib/ascii/shaders';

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
}

interface FieldUniforms {
  readonly uGridSize: WebGLUniformLocation | null;
  readonly uResolution: WebGLUniformLocation | null;
  readonly uTime: WebGLUniformLocation | null;
  readonly uReducedMotion: WebGLUniformLocation | null;
  readonly uMorphFrom: WebGLUniformLocation | null;
  readonly uMorphTo: WebGLUniformLocation | null;
  readonly uMorphProgress: WebGLUniformLocation | null;
  readonly uIntroActive: WebGLUniformLocation | null;
  readonly uLetterEdges: WebGLUniformLocation | null;
  readonly uWormCrawl: WebGLUniformLocation | null;
  readonly uLetterReveal: WebGLUniformLocation | null;
  readonly uLetterBurp: WebGLUniformLocation | null;
  readonly uCrimsonSweep: WebGLUniformLocation | null;
  readonly uBlackHole: WebGLUniformLocation | null;
  readonly uBhRise: WebGLUniformLocation | null;
  readonly uWhiteHoleBurst: WebGLUniformLocation | null;
  readonly uMagnetPull: WebGLUniformLocation | null;
  readonly uPointer: WebGLUniformLocation | null;
  readonly uPointerVel: WebGLUniformLocation | null;
  readonly uPointerActive: WebGLUniformLocation | null;
  readonly uWordmark: WebGLUniformLocation | null;
  readonly uImageTex: WebGLUniformLocation | null;
  readonly uHasImage: WebGLUniformLocation | null;
  readonly uImageMix: WebGLUniformLocation | null;
}

interface CompositeUniforms {
  readonly uResolution: WebGLUniformLocation | null;
  readonly uCellSize: WebGLUniformLocation | null;
  readonly uGridSize: WebGLUniformLocation | null;
  readonly uOpacity: WebGLUniformLocation | null;
  readonly uFieldTex: WebGLUniformLocation | null;
  readonly uAtlas: WebGLUniformLocation | null;
  readonly uGlyphCount: WebGLUniformLocation | null;
  readonly uAtlasSlot: WebGLUniformLocation | null;
  readonly uAtlasTexSize: WebGLUniformLocation | null;
  readonly uAtlasPad: WebGLUniformLocation | null;
}

function compileShader(
  gl: WebGL2RenderingContext,
  type: number,
  source: string,
): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) {
    throw new Error('Failed to create WebGL2 shader');
  }
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader) ?? 'Unknown shader compile error';
    gl.deleteShader(shader);
    throw new Error(`WebGL2 shader compile failed: ${info}`);
  }
  return shader;
}

function linkProgram(
  gl: WebGL2RenderingContext,
  vsSource: string,
  fsSource: string,
): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSource);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSource);
  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    throw new Error('Failed to create WebGL2 program');
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(program) ?? 'Unknown link error';
    gl.deleteProgram(program);
    throw new Error(`WebGL2 link failed: ${info}`);
  }
  return program;
}

function createTexture(
  gl: WebGL2RenderingContext,
  filter: number,
): WebGLTexture {
  const tex = gl.createTexture();
  if (!tex) {
    throw new Error('Failed to create WebGL2 texture');
  }
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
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

/**
 * 2-Pass WebGL2 renderer:
 *  Pass 1: Offscreen `cols x rows` FBO runs 48-step 3D SDF raymarching (~150x faster).
 *  Pass 2: Full-res composite samples the FBO via integer `texelFetch`, applies 4x4 Bayer
 *          ordered dithering, blits padded JetBrains Mono atlas glyphs, and adds subtle
 *          phosphor scanline modulation.
 */
export class AsciiWebGL2Renderer {
  private readonly gl: WebGL2RenderingContext;
  private fieldProgram: WebGLProgram | null = null;
  private compositeProgram: WebGLProgram | null = null;
  private fieldUniforms: FieldUniforms | null = null;
  private compositeUniforms: CompositeUniforms | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private vbo: WebGLBuffer | null = null;

  private fieldFbo: WebGLFramebuffer | null = null;
  private fieldTex: WebGLTexture | null = null;
  private fieldW = 0;
  private fieldH = 0;

  private atlasTex: WebGLTexture | null = null;
  private atlasSlotW = 16;
  private atlasSlotH = 24;
  private atlasTexW = 160;
  private atlasTexH = 24;
  private atlasPad = 2;

  private wordmarkTex: WebGLTexture | null = null;
  private imageTex: WebGLTexture | null = null;
  private letterEdgesBuf = new Float32Array(9);
  private lastEdgesKey = '';
  private disposed = false;

  private constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.initPipeline();
  }

  static create(canvas: HTMLCanvasElement): AsciiWebGL2Renderer | null {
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

    try {
      return new AsciiWebGL2Renderer(gl);
    } catch (err) {
      if (process.env.NODE_ENV !== 'production') {
        console.warn('[AsciiWebGL2Renderer] Falling back to Canvas2D:', err);
      }
      return null;
    }
  }

  private initPipeline(): void {
    const gl = this.gl;

    const fieldProgram = linkProgram(
      gl,
      ASCII_VERTEX_SHADER,
      ASCII_FIELD_FRAGMENT_SHADER,
    );
    const compositeProgram = linkProgram(
      gl,
      ASCII_VERTEX_SHADER,
      ASCII_COMPOSITE_FRAGMENT_SHADER,
    );

    const vertices = new Float32Array([-1, -1, 3, -1, -1, 3]);
    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    if (!vao || !vbo) {
      gl.deleteProgram(fieldProgram);
      gl.deleteProgram(compositeProgram);
      throw new Error('Failed to allocate fullscreen geometry');
    }

    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    const fieldFbo = gl.createFramebuffer();
    if (!fieldFbo) {
      throw new Error('Failed to create cell framebuffer');
    }

    this.fieldProgram = fieldProgram;
    this.compositeProgram = compositeProgram;
    this.vao = vao;
    this.vbo = vbo;
    this.fieldFbo = fieldFbo;
    this.fieldTex = createTexture(gl, gl.NEAREST);
    this.fieldW = 0;
    this.fieldH = 0;

    this.atlasTex = createTexture(gl, gl.LINEAR);
    this.wordmarkTex = createTexture(gl, gl.LINEAR);
    this.imageTex = createTexture(gl, gl.LINEAR);

    this.fieldUniforms = {
      uGridSize: gl.getUniformLocation(fieldProgram, 'uGridSize'),
      uResolution: gl.getUniformLocation(fieldProgram, 'uResolution'),
      uTime: gl.getUniformLocation(fieldProgram, 'uTime'),
      uReducedMotion: gl.getUniformLocation(fieldProgram, 'uReducedMotion'),
      uMorphFrom: gl.getUniformLocation(fieldProgram, 'uMorphFrom'),
      uMorphTo: gl.getUniformLocation(fieldProgram, 'uMorphTo'),
      uMorphProgress: gl.getUniformLocation(fieldProgram, 'uMorphProgress'),
      uIntroActive: gl.getUniformLocation(fieldProgram, 'uIntroActive'),
      uLetterEdges: gl.getUniformLocation(fieldProgram, 'uLetterEdges[0]'),
      uWormCrawl: gl.getUniformLocation(fieldProgram, 'uWormCrawl'),
      uLetterReveal: gl.getUniformLocation(fieldProgram, 'uLetterReveal'),
      uLetterBurp: gl.getUniformLocation(fieldProgram, 'uLetterBurp'),
      uCrimsonSweep: gl.getUniformLocation(fieldProgram, 'uCrimsonSweep'),
      uBlackHole: gl.getUniformLocation(fieldProgram, 'uBlackHole'),
      uBhRise: gl.getUniformLocation(fieldProgram, 'uBhRise'),
      uWhiteHoleBurst: gl.getUniformLocation(fieldProgram, 'uWhiteHoleBurst'),
      uMagnetPull: gl.getUniformLocation(fieldProgram, 'uMagnetPull'),
      uPointer: gl.getUniformLocation(fieldProgram, 'uPointer'),
      uPointerVel: gl.getUniformLocation(fieldProgram, 'uPointerVel'),
      uPointerActive: gl.getUniformLocation(fieldProgram, 'uPointerActive'),
      uWordmark: gl.getUniformLocation(fieldProgram, 'uWordmark'),
      uImageTex: gl.getUniformLocation(fieldProgram, 'uImageTex'),
      uHasImage: gl.getUniformLocation(fieldProgram, 'uHasImage'),
      uImageMix: gl.getUniformLocation(fieldProgram, 'uImageMix'),
    };

    this.compositeUniforms = {
      uResolution: gl.getUniformLocation(compositeProgram, 'uResolution'),
      uCellSize: gl.getUniformLocation(compositeProgram, 'uCellSize'),
      uGridSize: gl.getUniformLocation(compositeProgram, 'uGridSize'),
      uOpacity: gl.getUniformLocation(compositeProgram, 'uOpacity'),
      uFieldTex: gl.getUniformLocation(compositeProgram, 'uFieldTex'),
      uAtlas: gl.getUniformLocation(compositeProgram, 'uAtlas'),
      uGlyphCount: gl.getUniformLocation(compositeProgram, 'uGlyphCount'),
      uAtlasSlot: gl.getUniformLocation(compositeProgram, 'uAtlasSlot'),
      uAtlasTexSize: gl.getUniformLocation(compositeProgram, 'uAtlasTexSize'),
      uAtlasPad: gl.getUniformLocation(compositeProgram, 'uAtlasPad'),
    };

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fieldFbo);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      this.fieldTex,
      0,
    );
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  private ensureFieldBuffer(cols: number, rows: number): void {
    if (!this.fieldTex || (this.fieldW === cols && this.fieldH === rows)) {
      return;
    }
    const gl = this.gl;
    this.fieldW = cols;
    this.fieldH = rows;
    gl.bindTexture(gl.TEXTURE_2D, this.fieldTex);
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

  restore(): boolean {
    if (this.disposed) return false;
    try {
      this.initPipeline();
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

  render(frame: WebGL2FrameParams): void {
    if (
      this.disposed ||
      this.gl.isContextLost() ||
      !this.fieldProgram ||
      !this.compositeProgram ||
      !this.fieldUniforms ||
      !this.compositeUniforms ||
      !this.vao ||
      !this.fieldFbo ||
      !this.fieldTex ||
      !this.atlasTex ||
      !this.wordmarkTex ||
      !this.imageTex
    ) {
      return;
    }

    const gl = this.gl;
    if (frame.opacity <= 0.001) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, frame.canvasW, frame.canvasH);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      return;
    }

    this.ensureFieldBuffer(frame.cols, frame.rows);
    gl.bindVertexArray(this.vao);

    // ---- Pass 1: 3D Raymarched SDF Field at cell resolution (`cols x rows`) ----
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fieldFbo);
    gl.viewport(0, 0, frame.cols, frame.rows);
    gl.disable(gl.BLEND);
    gl.useProgram(this.fieldProgram);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.wordmarkTex);
    gl.uniform1i(this.fieldUniforms.uWordmark, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.imageTex);
    gl.uniform1i(this.fieldUniforms.uImageTex, 1);

    gl.uniform2f(this.fieldUniforms.uGridSize, frame.cols, frame.rows);
    gl.uniform2f(this.fieldUniforms.uResolution, frame.canvasW, frame.canvasH);
    gl.uniform1f(this.fieldUniforms.uTime, frame.timeSec);
    gl.uniform1f(
      this.fieldUniforms.uReducedMotion,
      frame.reducedMotion ? 1 : 0,
    );
    gl.uniform1i(this.fieldUniforms.uMorphFrom, frame.morphFrom);
    gl.uniform1i(this.fieldUniforms.uMorphTo, frame.morphTo);
    gl.uniform1f(this.fieldUniforms.uMorphProgress, frame.morphProgress);
    gl.uniform1f(this.fieldUniforms.uIntroActive, frame.introActive ? 1 : 0);
    if (this.fieldUniforms.uLetterEdges) {
      const key = frame.letterEdges.join(',');
      if (key !== this.lastEdgesKey) {
        this.lastEdgesKey = key;
        for (let i = 0; i < 9; i += 1) {
          this.letterEdgesBuf[i] = frame.letterEdges[i] ?? i / 8;
        }
      }
      gl.uniform1fv(this.fieldUniforms.uLetterEdges, this.letterEdgesBuf);
    }
    gl.uniform1f(this.fieldUniforms.uWormCrawl, frame.wormCrawl);
    gl.uniform1f(this.fieldUniforms.uLetterReveal, frame.letterReveal);
    gl.uniform1f(this.fieldUniforms.uLetterBurp, frame.letterBurp);
    gl.uniform1f(this.fieldUniforms.uCrimsonSweep, frame.crimsonSweep);
    gl.uniform1f(this.fieldUniforms.uBlackHole, frame.blackHole);
    gl.uniform1f(this.fieldUniforms.uBhRise, frame.bhRise);
    gl.uniform1f(this.fieldUniforms.uWhiteHoleBurst, frame.whiteHoleBurst);
    gl.uniform1f(this.fieldUniforms.uMagnetPull, frame.magnetPull);
    gl.uniform2f(this.fieldUniforms.uPointer, frame.pointerX, frame.pointerY);
    gl.uniform2f(
      this.fieldUniforms.uPointerVel,
      frame.pointerVelX,
      frame.pointerVelY,
    );
    gl.uniform1f(this.fieldUniforms.uPointerActive, frame.pointerActive);
    gl.uniform1f(this.fieldUniforms.uHasImage, frame.hasImage ? 1 : 0);
    gl.uniform1f(this.fieldUniforms.uImageMix, frame.imageMix);

    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // ---- Pass 2: Full-res Bayer-dithered padded glyph atlas composite ----
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, frame.canvasW, frame.canvasH);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.useProgram(this.compositeProgram);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.fieldTex);
    gl.uniform1i(this.compositeUniforms.uFieldTex, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
    gl.uniform1i(this.compositeUniforms.uAtlas, 1);

    gl.uniform2f(
      this.compositeUniforms.uResolution,
      frame.canvasW,
      frame.canvasH,
    );
    gl.uniform2f(this.compositeUniforms.uCellSize, frame.cellW, frame.cellH);
    gl.uniform2f(this.compositeUniforms.uGridSize, frame.cols, frame.rows);
    gl.uniform1f(this.compositeUniforms.uOpacity, frame.opacity);
    gl.uniform1f(this.compositeUniforms.uGlyphCount, frame.glyphCount);
    gl.uniform2f(
      this.compositeUniforms.uAtlasSlot,
      this.atlasSlotW,
      this.atlasSlotH,
    );
    gl.uniform2f(
      this.compositeUniforms.uAtlasTexSize,
      this.atlasTexW,
      this.atlasTexH,
    );
    gl.uniform1f(this.compositeUniforms.uAtlasPad, this.atlasPad);

    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    const gl = this.gl;
    if (!gl.isContextLost()) {
      if (this.atlasTex) gl.deleteTexture(this.atlasTex);
      if (this.wordmarkTex) gl.deleteTexture(this.wordmarkTex);
      if (this.imageTex) gl.deleteTexture(this.imageTex);
      if (this.fieldTex) gl.deleteTexture(this.fieldTex);
      if (this.fieldFbo) gl.deleteFramebuffer(this.fieldFbo);
      if (this.vbo) gl.deleteBuffer(this.vbo);
      if (this.vao) gl.deleteVertexArray(this.vao);
      if (this.fieldProgram) gl.deleteProgram(this.fieldProgram);
      if (this.compositeProgram) gl.deleteProgram(this.compositeProgram);
    }
    this.atlasTex = null;
    this.wordmarkTex = null;
    this.imageTex = null;
    this.fieldTex = null;
    this.fieldFbo = null;
    this.vbo = null;
    this.vao = null;
    this.fieldProgram = null;
    this.compositeProgram = null;
    this.fieldUniforms = null;
    this.compositeUniforms = null;
  }
}
