import { buildGlyphAtlas, waitForMonoFont } from '@/lib/ascii/atlas';
import {
  ASCII_MORPH_INDEX,
  computeAlignedCellMetrics,
  DEFAULT_ASCII_CONFIG,
} from '@/lib/ascii/constants';
import { AsciiCanvas2DRenderer } from '@/lib/ascii/renderer-canvas2d';
import { AsciiWebGL2Renderer } from '@/lib/ascii/renderer-webgl2';
import { buildWordmarkMask, waitForDisplayFont } from '@/lib/ascii/wordmark-mask';
import { SITE_CONFIG } from '@/config/site';
import type {
  AsciiCanvasMode,
  AsciiDebugSnapshot,
  AsciiEngineConfig,
  AsciiIntroState,
  AsciiMorphId,
  AsciiRendererBackend,
} from '@/types/ascii';

export interface AsciiEngineController {
  readonly backend: AsciiRendererBackend;
  setMorph(from: AsciiMorphId, to: AsciiMorphId, progress: number): void;
  setIntroState(state: AsciiIntroState): void;
  setOpacity(value: number): void;
  setMode(mode: AsciiCanvasMode): void;
  setPointer(xNorm: number, yNorm: number, active: boolean): void;
  setReducedMotion(reduced: boolean): void;
  setImageSource(source: TexImageSource | null, mix: number): void;
  resize(widthCss: number, heightCss: number, dpr?: number): void;
  pause(): void;
  resume(): void;
  step(nowMs: number): void;
  getDebugSnapshot(): AsciiDebugSnapshot;
  dispose(): void;
}

/**
 * Unified ASCII rendering controller. Creates zero internal requestAnimationFrame loops
 * so Phase 3's gsap.ticker can drive DOM, Lenis, and ASCII ticks in one exact frame.
 */
export class AsciiEngine implements AsciiEngineController {
  private readonly canvas: HTMLCanvasElement;
  private readonly config: AsciiEngineConfig;
  private webgl: AsciiWebGL2Renderer | null = null;
  private canvas2d: AsciiCanvas2DRenderer | null = null;
  private _backend: AsciiRendererBackend = 'none';

  private disposed = false;
  private contextLost = false;
  private paused = false;
  private mode: AsciiCanvasMode = 'active';
  private reducedMotion = false;

  private canvasW = 1;
  private canvasH = 1;
  private cellW = 11;
  private cellH = 18;
  private cols = 1;
  private rows = 1;
  private dpr = 1;

  private morphFromId: AsciiMorphId = 'shield';
  private morphToId: AsciiMorphId = 'shield';
  private morphProgress = 0;
  private introState: AsciiIntroState = {
    active: false,
    wormCrawl: 0,
    letterReveal: 1,
    letterBurp: 0,
    crimsonSweep: 0,
    blackHole: 0,
    bhRise: 0,
    whiteHoleBurst: 0,
    magnetPull: 0,
  };
  private letterEdges: readonly number[] = Array.from(
    { length: 9 },
    (_, i) => i / 8,
  );
  private opacity = 1;

  private targetPointerX = 0.5;
  private targetPointerY = 0.5;
  private pointerX = 0.5;
  private pointerY = 0.5;
  private pointerVelX = 0;
  private pointerVelY = 0;
  private pointerInside = false;
  private pointerActive = 0;
  private pointerSpeed = 0;

  private hasImage = false;
  private imageMix = 0;

  private startTimeMs = 0;
  private lastTickMs = 0;
  private smoothFrameMs = 8.3;
  private smoothFps = 120;
  private elapsedTimeSec = 0;

  // Adaptive low-end device lag compensation (never downscales fast GPUs)
  private lastViewportW = 1280;
  private lastViewportH = 720;
  private lastDprRaw = 1;
  private qualityLevel = 0; // 0 = native 8x12, 1 = relaxed (~1.3x), 2 = eco (~1.6x)
  private slowFrameAccumulator = 0;
  private lastDownshiftMs = 0;

  private handleContextLost: (event: Event) => void;
  private handleContextRestored: () => void;

  constructor(
    canvas: HTMLCanvasElement,
    config: AsciiEngineConfig = DEFAULT_ASCII_CONFIG,
  ) {
    this.canvas = canvas;
    this.config = config;

    this.handleContextLost = (event: Event) => {
      event.preventDefault();
      this.contextLost = true;
    };

    this.handleContextRestored = () => {
      if (this.disposed) return;
      this.contextLost = false;
      if (this.webgl && this.webgl.restore()) {
        this.rebuildAssets(true);
        this.renderCurrentFrame();
      } else {
        this.switchToCanvas2D();
      }
    };

    this.canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.canvas.addEventListener(
      'webglcontextrestored',
      this.handleContextRestored,
      false,
    );

    const glRenderer = AsciiWebGL2Renderer.create(canvas);
    if (glRenderer) {
      this.webgl = glRenderer;
      this._backend = 'webgl2';
    } else {
      this.switchToCanvas2D();
    }

    const rect = canvas.getBoundingClientRect();
    this.resize(
      Math.max(1, rect.width || window.innerWidth),
      Math.max(1, rect.height || window.innerHeight),
      window.devicePixelRatio || 1,
    );

    // Hot-swap atlas & wordmark mask once webfonts resolve (non-blocking)
    void this.upgradeFontsWhenReady();
  }

  get backend(): AsciiRendererBackend {
    return this._backend;
  }

  private switchToCanvas2D(): void {
    if (this.webgl) {
      this.webgl.dispose();
      this.webgl = null;
    }
    if (!this.canvas2d) {
      this.canvas2d = new AsciiCanvas2DRenderer(this.canvas);
    }
    this._backend = 'canvas2d';
    const mask = buildWordmarkMask(SITE_CONFIG.wordmark, 1600, 400, false);
    this.canvas2d.uploadWordmark(mask.canvas);
  }

  private rebuildAssets(usesLoadedFont: boolean): void {
    if (this.disposed) return;
    if (this.webgl) {
      const atlas = buildGlyphAtlas(
        this.cellW,
        this.cellH,
        this.config.ramp,
        usesLoadedFont,
      );
      this.webgl.uploadAtlas(atlas);

      const mask = buildWordmarkMask(SITE_CONFIG.wordmark, 1600, 400, usesLoadedFont);
      this.letterEdges = mask.letterEdges;
      this.webgl.uploadWordmark(mask.canvas);
    } else if (this.canvas2d) {
      const mask = buildWordmarkMask(SITE_CONFIG.wordmark, 1600, 400, usesLoadedFont);
      this.letterEdges = mask.letterEdges;
      this.canvas2d.uploadWordmark(mask.canvas);
    }
  }

  private async upgradeFontsWhenReady(): Promise<void> {
    const [monoLoaded, displayLoaded] = await Promise.all([
      waitForMonoFont(this.config.fontRaceTimeoutMs),
      waitForDisplayFont(this.config.fontRaceTimeoutMs),
    ]);
    if (this.disposed) return;
    if (monoLoaded || displayLoaded) {
      this.rebuildAssets(true);
      this.renderCurrentFrame();
    }
  }

  setMorph(from: AsciiMorphId, to: AsciiMorphId, progress: number): void {
    this.morphFromId = from;
    this.morphToId = to;
    this.morphProgress = Math.min(1, Math.max(0, progress));
    if (this.reducedMotion || this.paused) {
      this.renderCurrentFrame();
    }
  }

  setIntroState(state: AsciiIntroState): void {
    this.introState = {
      active: state.active,
      wormCrawl: Math.min(1, Math.max(0, state.wormCrawl)),
      letterReveal: Math.min(1, Math.max(0, state.letterReveal)),
      letterBurp: Math.min(1, Math.max(0, state.letterBurp)),
      crimsonSweep: Math.min(1, Math.max(0, state.crimsonSweep)),
      blackHole: Math.min(1, Math.max(0, state.blackHole)),
      bhRise: Math.min(1, Math.max(0, state.bhRise)),
      whiteHoleBurst: Math.min(1, Math.max(0, state.whiteHoleBurst)),
      magnetPull: Math.min(1, Math.max(0, state.magnetPull)),
    };
    if (this.reducedMotion || this.paused) {
      this.renderCurrentFrame();
    }
  }

  setOpacity(value: number): void {
    this.opacity = Math.min(1, Math.max(0, value));
    if (this.reducedMotion || this.paused) {
      this.renderCurrentFrame();
    }
  }

  setMode(mode: AsciiCanvasMode): void {
    this.mode = mode;
    if (mode === 'paused') {
      this.pause();
    } else {
      this.resume();
    }
  }

  setPointer(xNorm: number, yNorm: number, active: boolean): void {
    // Convert DOM top-down normalized Y into WebGL bottom-up normalized Y
    this.targetPointerX = Math.min(1, Math.max(0, xNorm));
    this.targetPointerY = 1 - Math.min(1, Math.max(0, yNorm));
    this.pointerInside = active;
  }

  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
    if (reduced) {
      this.pointerActive = 0;
      this.pointerSpeed = 0;
      this.pointerVelX = 0;
      this.pointerVelY = 0;
    }
    this.renderCurrentFrame();
  }

  setImageSource(source: TexImageSource | null, mix: number): void {
    this.imageMix = Math.min(1, Math.max(0, mix));
    if (source && this.webgl) {
      this.webgl.uploadImage(source);
      this.hasImage = true;
    } else {
      this.hasImage = false;
    }
    if (this.reducedMotion || this.paused) {
      this.renderCurrentFrame();
    }
  }

  resize(widthCss: number, heightCss: number, dprRaw = 1): void {
    if (this.disposed) return;
    this.lastViewportW = widthCss;
    this.lastViewportH = heightCss;
    this.lastDprRaw = dprRaw;

    // Apply adaptive quality scaling only when sustained lag was measured
    const qualityScale =
      this.qualityLevel === 2 ? 1.58 : this.qualityLevel === 1 ? 1.28 : 1;
    const effectiveConfig: AsciiEngineConfig =
      qualityScale === 1
        ? this.config
        : {
            ...this.config,
            desktopCellPx: this.config.desktopCellPx * qualityScale,
          };

    const metrics = computeAlignedCellMetrics(
      widthCss,
      heightCss,
      dprRaw,
      effectiveConfig,
    );

    const sizeChanged =
      metrics.canvasW !== this.canvasW || metrics.canvasH !== this.canvasH;
    const cellChanged =
      metrics.cellW !== this.cellW || metrics.cellH !== this.cellH;

    this.dpr = metrics.dpr;
    this.canvasW = metrics.canvasW;
    this.canvasH = metrics.canvasH;
    this.cellW = metrics.cellW;
    this.cellH = metrics.cellH;
    this.cols = metrics.cols;
    this.rows = metrics.rows;

    if (sizeChanged) {
      this.canvas.width = this.canvasW;
      this.canvas.height = this.canvasH;
    }

    if (cellChanged || sizeChanged) {
      this.rebuildAssets(false);
    }

    this.renderCurrentFrame();
  }

  pause(): void {
    this.paused = true;
  }

  resume(): void {
    this.paused = false;
    this.lastTickMs = performance.now();
  }

  step(nowMs: number): void {
    if (
      this.disposed ||
      this.paused ||
      this.contextLost ||
      (typeof document !== 'undefined' && document.hidden)
    ) {
      return;
    }

    if (this.startTimeMs === 0) {
      this.startTimeMs = nowMs;
      this.lastTickMs = nowMs;
    }

    // Ignore tab-backgrounded / GC spikes (> 120ms) when measuring steady GPU cost
    const rawDelta = nowMs - this.lastTickMs;
    const rawDtMs = Math.max(0.1, Math.min(100, rawDelta));
    this.lastTickMs = nowMs;

    // Exponentially smoothed telemetry for dev overlay & adaptive lag compensation
    this.smoothFrameMs = this.smoothFrameMs * 0.9 + rawDtMs * 0.1;
    this.smoothFps = Math.min(240, 1000 / Math.max(this.smoothFrameMs, 1));

    // Adaptive resolution downshift on sustained low-end lag (< 36fps for ~24 valid frames)
    if (
      !this.reducedMotion &&
      this.qualityLevel < 2 &&
      rawDelta < 120 &&
      nowMs - this.startTimeMs > 2500 &&
      nowMs - this.lastDownshiftMs > 2200
    ) {
      if (this.smoothFrameMs > 28) {
        this.slowFrameAccumulator += 1;
        if (this.slowFrameAccumulator >= 24) {
          this.qualityLevel += 1;
          this.slowFrameAccumulator = 0;
          this.lastDownshiftMs = nowMs;
          this.resize(this.lastViewportW, this.lastViewportH, this.lastDprRaw);
        }
      } else {
        this.slowFrameAccumulator = Math.max(0, this.slowFrameAccumulator - 1);
      }
    }

    const dtSec = rawDtMs / 1000;
    if (!this.reducedMotion) {
      this.elapsedTimeSec += dtSec;
    }

    // Physically smoothed pointer follow + signed directional velocity vector
    const followRate = 1 - Math.exp(-dtSec * 12.5);
    const prevX = this.pointerX;
    const prevY = this.pointerY;
    this.pointerX += (this.targetPointerX - this.pointerX) * followRate;
    this.pointerY += (this.targetPointerY - this.pointerY) * followRate;

    const instVelX = (this.pointerX - prevX) / Math.max(dtSec, 0.008);
    const instVelY = (this.pointerY - prevY) / Math.max(dtSec, 0.008);
    const velBlend = 1 - Math.exp(-dtSec * 10);
    this.pointerVelX = Math.max(-2.5, Math.min(2.5, this.pointerVelX + (instVelX - this.pointerVelX) * velBlend));
    this.pointerVelY = Math.max(-2.5, Math.min(2.5, this.pointerVelY + (instVelY - this.pointerVelY) * velBlend));

    const instSpeed = Math.min(1, Math.hypot(this.pointerVelX, this.pointerVelY) * 0.65);
    const decaySpeed = Math.exp(-dtSec * 5.2);
    const decayActive = Math.exp(-dtSec * 3.0);

    this.pointerSpeed = Math.max(instSpeed, this.pointerSpeed * decaySpeed);
    this.pointerActive = this.pointerInside
      ? Math.min(1, this.pointerActive + dtSec * 7.5)
      : this.pointerActive * decayActive;

    this.renderCurrentFrame();
  }

  private renderCurrentFrame(): void {
    if (this.disposed || this.contextLost) return;

    const frame = {
      canvasW: this.canvasW,
      canvasH: this.canvasH,
      cols: this.cols,
      rows: this.rows,
      cellW: this.cellW,
      cellH: this.cellH,
      timeSec: this.elapsedTimeSec,
      reducedMotion: this.reducedMotion,
      opacity: this.opacity,
      morphFrom: ASCII_MORPH_INDEX[this.morphFromId],
      morphTo: ASCII_MORPH_INDEX[this.morphToId],
      morphProgress: this.morphProgress,
      introActive: this.introState.active,
      letterEdges: this.letterEdges,
      wormCrawl: this.introState.wormCrawl,
      letterReveal: this.introState.letterReveal,
      letterBurp: this.introState.letterBurp,
      crimsonSweep: this.introState.crimsonSweep,
      blackHole: this.introState.blackHole,
      bhRise: this.introState.bhRise,
      whiteHoleBurst: this.introState.whiteHoleBurst,
      magnetPull: this.introState.magnetPull,
      pointerX: this.pointerX,
      pointerY: this.pointerY,
      pointerVelX: this.pointerVelX,
      pointerVelY: this.pointerVelY,
      pointerActive: this.pointerActive,
      glyphCount: this.config.ramp.length,
      hasImage: this.hasImage,
      imageMix: this.imageMix,
    };

    if (this.webgl) {
      this.webgl.render(frame);
    } else if (this.canvas2d) {
      this.canvas2d.render(frame);
    }
  }

  getDebugSnapshot(): AsciiDebugSnapshot {
    return {
      backend: this._backend,
      fps: Math.round(this.smoothFps),
      frameTimeMs: Number(this.smoothFrameMs.toFixed(2)),
      cols: this.cols,
      rows: this.rows,
      dpr: this.dpr,
      activeMorph: this.morphFromId,
      targetMorph: this.morphToId,
      blendProgress: Number(this.morphProgress.toFixed(2)),
      mode: this.paused ? 'paused' : this.mode,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    this.canvas.removeEventListener(
      'webglcontextrestored',
      this.handleContextRestored,
    );
    if (this.webgl) {
      this.webgl.dispose();
      this.webgl = null;
    }
    if (this.canvas2d) {
      this.canvas2d.dispose();
      this.canvas2d = null;
    }
    this._backend = 'none';
  }
}
