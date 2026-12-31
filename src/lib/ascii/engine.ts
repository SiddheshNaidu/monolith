import { buildGlyphAtlas, waitForMonoFont } from '@/lib/ascii/atlas';
import {
  ASCII_MORPH_INDEX,
  computeAlignedCellMetrics,
  DEFAULT_ASCII_CONFIG,
} from '@/lib/ascii/constants';
import {
  ASCII_QUALITY_PROFILES,
  detectHardwareQualityTier,
  stepDownQualityTier,
} from '@/lib/ascii/quality';
import { AsciiCanvas2DRenderer } from '@/lib/ascii/renderer-canvas2d';
import { AsciiWebGL2Renderer } from '@/lib/ascii/renderer-webgl2';
import { shouldBypassIntroForDevice } from '@/lib/ascii/quality';
import { buildWordmarkMask } from '@/lib/ascii/wordmark-mask';
import { SITE_CONFIG } from '@/config/site';
import type {
  AsciiCanvasMode,
  AsciiDebugSnapshot,
  AsciiEngineConfig,
  AsciiIntroState,
  AsciiMorphId,
  AsciiQualityOverride,
  AsciiQualityProfile,
  AsciiQualityTier,
  AsciiRendererBackend,
} from '@/types/ascii';

export interface AsciiEngineController {
  readonly backend: AsciiRendererBackend;
  readonly qualityTier: AsciiQualityTier;
  readonly gpuRenderer: string;
  readonly isFirstFrameReady: boolean;
  readonly bootProgress: number;
  startBackgroundCompiles(): void;
  setMorph(from: AsciiMorphId, to: AsciiMorphId, progress: number): void;
  setIntroState(state: AsciiIntroState): void;
  setOpacity(value: number): void;
  setMode(mode: AsciiCanvasMode): void;
  setPointer(xNorm: number, yNorm: number, active: boolean): void;
  setReducedMotion(reduced: boolean): void;
  setImageSource(source: TexImageSource | null, mix: number): void;
  setQualityOverride(override: AsciiQualityOverride): void;
  resize(widthCss: number, heightCss: number, dpr?: number): void;
  pause(): void;
  resume(): void;
  step(nowMs: number): void;
  getDebugSnapshot(): AsciiDebugSnapshot;
  dispose(): void;
}

/**
 * Unified ASCII rendering controller. Creates zero internal requestAnimationFrame loops
 * so gsap.ticker can drive DOM, Lenis, and ASCII ticks in one exact frame.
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
  private smoothFrameMs = 16.6;
  private smoothFps = 60;
  private lastRenderDrawMs = 0;
  private elapsedTimeSec = 0;

  private fontsReady = false;
  private wordmarkBuilt = false;
  private cachedGpuRenderer = 'Canvas2D';

  private lastViewportW = 1280;
  private lastViewportH = 720;
  private lastDprRaw = 1;
  private _tierOverride: AsciiQualityOverride = 'auto';
  private _activeTier: AsciiQualityTier = 'balanced';
  private startupFrameSum = 0;
  private startupFrameCount = 0;
  private startupWindowStartMs = 0;
  private startupSettled = false;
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
      this.wordmarkBuilt = false;
      if (this.webgl && this.webgl.restore()) {
        this.rebuildAssets(this.fontsReady, true);
        this.renderCurrentFrame(true);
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

    const probed = AsciiWebGL2Renderer.probeContext(canvas);
    if (probed) {
      this.cachedGpuRenderer = probed.gpuRenderer;
      this._activeTier = detectHardwareQualityTier(probed.gpuRenderer);
      const profile = ASCII_QUALITY_PROFILES[this._activeTier];
      const priorityKey =
        typeof window !== 'undefined' &&
        window.location.pathname === '/' &&
        !shouldBypassIntroForDevice(probed.gpuRenderer)
          ? 'intro'
          : 'shield';
      const glRenderer = AsciiWebGL2Renderer.createFromContext(
        probed.gl,
        probed.gpuRenderer,
        {
          crystal: profile.rayStepsCrystal,
          terrain: profile.rayStepsTerrain,
          nexus: profile.rayStepsNexus,
        },
        priorityKey,
      );
      if (glRenderer) {
        this.webgl = glRenderer;
        this._backend = 'webgl2';
      } else {
        this.switchToCanvas2D();
      }
    } else {
      this._activeTier = detectHardwareQualityTier();
      this.switchToCanvas2D();
    }

    const rect = canvas.getBoundingClientRect();
    this.resize(
      Math.max(1, rect.width || window.innerWidth),
      Math.max(1, rect.height || window.innerHeight),
      window.devicePixelRatio || 1,
    );

    // Hot-swap atlas & wordmark mask once IBM Plex Mono resolves (non-blocking)
    void this.upgradeFontsWhenReady();
  }

  get backend(): AsciiRendererBackend {
    return this._backend;
  }

  get qualityTier(): AsciiQualityTier {
    return this._activeTier;
  }

  get gpuRenderer(): string {
    return this.cachedGpuRenderer;
  }

  get isFirstFrameReady(): boolean {
    if (this.webgl) {
      return this.webgl.hasFirstDraw;
    }
    return this.canvas2d !== null;
  }

  get bootProgress(): number {
    if (!this.webgl) {
      return this.canvas2d ? 1 : 0.3;
    }
    if (this.webgl.hasFirstDraw) return 1.0;
    if (this.webgl.isPriorityReady && this.webgl.isCompositeReady) return 0.9;
    if (this.webgl.isCompositeReady) return 0.72;
    if (this.wordmarkBuilt) return 0.5;
    return 0.3;
  }

  startBackgroundCompiles(): void {
    this.webgl?.startBackgroundCompiles();
  }

  private getActiveProfile(): AsciiQualityProfile {
    return ASCII_QUALITY_PROFILES[this._activeTier];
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
    this._activeTier = 'lite';
    this.cachedGpuRenderer = 'Canvas2D Fallback';
    this.wordmarkBuilt = false;
    this.ensureWordmark(this.fontsReady);
  }

  private ensureWordmark(usesLoadedFont: boolean): void {
    if (this.wordmarkBuilt || this.disposed) return;
    const mask = buildWordmarkMask(SITE_CONFIG.wordmark, 1600, 400, usesLoadedFont);
    this.letterEdges = mask.letterEdges;
    if (this.webgl) {
      this.webgl.uploadWordmark(mask.canvas);
    } else if (this.canvas2d) {
      this.canvas2d.uploadWordmark(mask.canvas);
    }
    this.wordmarkBuilt = true;
  }

  private rebuildAssets(usesLoadedFont: boolean, forceWordmark = false): void {
    if (this.disposed) return;
    if (this.webgl) {
      const atlas = buildGlyphAtlas(
        this.cellW,
        this.cellH,
        this.config.ramp,
        usesLoadedFont,
      );
      this.webgl.uploadAtlas(atlas);
    }
    if (forceWordmark) {
      this.wordmarkBuilt = false;
    }
    this.ensureWordmark(usesLoadedFont);
  }

  private async upgradeFontsWhenReady(): Promise<void> {
    const monoLoaded = await waitForMonoFont(this.config.fontRaceTimeoutMs);
    if (this.disposed || !monoLoaded) return;
    this.fontsReady = true;
    this.rebuildAssets(true, true);
    this.renderCurrentFrame(true);
  }

  private applyQualityTier(nextTier: AsciiQualityTier): void {
    if (this.disposed || nextTier === this._activeTier) return;
    this._activeTier = nextTier;
    const profile = ASCII_QUALITY_PROFILES[nextTier];
    if (this.webgl) {
      this.webgl.setStepConfig({
        crystal: profile.rayStepsCrystal,
        terrain: profile.rayStepsTerrain,
        nexus: profile.rayStepsNexus,
      });
    }
    this.resize(this.lastViewportW, this.lastViewportH, this.lastDprRaw);
  }

  setQualityOverride(override: AsciiQualityOverride): void {
    this._tierOverride = override;
    this.slowFrameAccumulator = 0;
    if (override === 'auto') {
      const detected = detectHardwareQualityTier(this.cachedGpuRenderer);
      this.startupFrameSum = 0;
      this.startupFrameCount = 0;
      this.startupWindowStartMs = 0;
      this.startupSettled = false;
      this.applyQualityTier(detected);
      return;
    }
    this.startupSettled = true;
    this.applyQualityTier(override);
  }

  setMorph(from: AsciiMorphId, to: AsciiMorphId, progress: number): void {
    this.morphFromId = from;
    this.morphToId = to;
    this.morphProgress = Math.min(1, Math.max(0, progress));
    if (this.reducedMotion || this.paused) {
      this.renderCurrentFrame(true);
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
      this.renderCurrentFrame(true);
    }
  }

  setOpacity(value: number): void {
    this.opacity = Math.min(1, Math.max(0, value));
    if (this.opacity <= 0.001 || this.reducedMotion || this.paused) {
      this.renderCurrentFrame(true);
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
    this.renderCurrentFrame(true);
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
      this.renderCurrentFrame(true);
    }
  }

  resize(widthCss: number, heightCss: number, dprRaw = 1): void {
    if (this.disposed) return;
    this.lastViewportW = widthCss;
    this.lastViewportH = heightCss;
    this.lastDprRaw = dprRaw;

    const metrics = computeAlignedCellMetrics(
      widthCss,
      heightCss,
      dprRaw,
      this.config,
      this.getActiveProfile(),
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
      this.rebuildAssets(this.fontsReady, false);
    }

    this.renderCurrentFrame(true);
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
      this.contextLost ||
      (typeof document !== 'undefined' && document.hidden)
    ) {
      return;
    }

    if (this.webgl) {
      const polled = this.webgl.pollCompilers();
      if (polled.newlyReadyScenes.length > 0 && this.webgl.hasFirstDraw) {
        const warmFrame = this.buildFrameParams();
        for (const key of polled.newlyReadyScenes) {
          this.webgl.warmupProgram(key, warmFrame);
        }
      }
      if (
        (polled.compositeJustReady || polled.priorityJustReady) &&
        this.webgl.isCompositeReady &&
        this.webgl.isPriorityReady
      ) {
        this.renderCurrentFrame(true);
      }
    }

    if (
      this.paused ||
      this.opacity <= 0.001 ||
      this.reducedMotion
    ) {
      return;
    }

    if (this.startTimeMs === 0) {
      this.startTimeMs = nowMs;
      this.lastTickMs = nowMs;
      this.startupWindowStartMs = nowMs;
    }

    const rawDelta = nowMs - this.lastTickMs;
    const rawDtMs = Math.max(0.1, Math.min(100, rawDelta));
    this.lastTickMs = nowMs;

    if (this._backend === 'webgl2') {
      this.smoothFrameMs = this.smoothFrameMs * 0.9 + rawDtMs * 0.1;
      this.smoothFps = Math.min(240, 1000 / Math.max(this.smoothFrameMs, 1));
    }

    // Rolling first ~1.2s active-render check -> auto-downshift if average > 24ms
    if (
      this._tierOverride === 'auto' &&
      this._activeTier !== 'lite' &&
      rawDelta < 120
    ) {
      if (!this.startupSettled) {
        this.startupFrameSum += rawDtMs;
        this.startupFrameCount += 1;
        if (nowMs - this.startupWindowStartMs >= 1200 && this.startupFrameCount >= 10) {
          const avgStartup = this.startupFrameSum / this.startupFrameCount;
          this.startupSettled = true;
          if (avgStartup > 24) {
            this.lastDownshiftMs = nowMs;
            this.applyQualityTier('lite');
          }
        }
      } else if (nowMs - this.lastDownshiftMs > 2200) {
        if (this.smoothFrameMs > 24) {
          this.slowFrameAccumulator += 1;
          if (this.slowFrameAccumulator >= 24) {
            this.slowFrameAccumulator = 0;
            this.lastDownshiftMs = nowMs;
            this.applyQualityTier(stepDownQualityTier(this._activeTier));
          }
        } else {
          this.slowFrameAccumulator = Math.max(0, this.slowFrameAccumulator - 1);
        }
      }
    }

    const dtSec = rawDtMs / 1000;
    this.elapsedTimeSec += dtSec;

    const followRate = 1 - Math.exp(-dtSec * 12.5);
    const prevX = this.pointerX;
    const prevY = this.pointerY;
    this.pointerX += (this.targetPointerX - this.pointerX) * followRate;
    this.pointerY += (this.targetPointerY - this.pointerY) * followRate;

    const instVelX = (this.pointerX - prevX) / Math.max(dtSec, 0.008);
    const instVelY = (this.pointerY - prevY) / Math.max(dtSec, 0.008);
    const velBlend = 1 - Math.exp(-dtSec * 10);
    this.pointerVelX = Math.max(
      -2.5,
      Math.min(2.5, this.pointerVelX + (instVelX - this.pointerVelX) * velBlend),
    );
    this.pointerVelY = Math.max(
      -2.5,
      Math.min(2.5, this.pointerVelY + (instVelY - this.pointerVelY) * velBlend),
    );

    const instSpeed = Math.min(
      1,
      Math.hypot(this.pointerVelX, this.pointerVelY) * 0.65,
    );
    const decaySpeed = Math.exp(-dtSec * 5.2);
    const decayActive = Math.exp(-dtSec * 3.0);

    this.pointerSpeed = Math.max(instSpeed, this.pointerSpeed * decaySpeed);
    this.pointerActive = this.pointerInside
      ? Math.min(1, this.pointerActive + dtSec * 7.5)
      : this.pointerActive * decayActive;

    this.renderCurrentFrame(false);
  }

  private buildFrameParams() {
    const profile = this.getActiveProfile();
    return {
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
      morphFromKey: this.morphFromId,
      morphToKey: this.morphToId,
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
      enableDust: profile.enableDust,
      enableScanlines: profile.enableScanlines,
    };
  }

  private renderCurrentFrame(force: boolean): void {
    if (this.disposed || this.contextLost) return;

    const frame = this.buildFrameParams();

    if (this.webgl) {
      this.webgl.render(frame);
    } else if (this.canvas2d) {
      const rendered = this.canvas2d.render(frame, force);
      if (rendered) {
        const nowMs = performance.now();
        if (this.lastRenderDrawMs > 0) {
          const drawDt = Math.max(1, Math.min(250, nowMs - this.lastRenderDrawMs));
          this.smoothFrameMs = this.smoothFrameMs * 0.8 + drawDt * 0.2;
          this.smoothFps = Math.min(120, 1000 / Math.max(this.smoothFrameMs, 1));
        } else {
          this.smoothFrameMs = 33.3;
          this.smoothFps = 30;
        }
        this.lastRenderDrawMs = nowMs;
      }
    }
  }

  getDebugSnapshot(): AsciiDebugSnapshot {
    const profile = this.getActiveProfile();
    return {
      backend: this._backend,
      tier: this._activeTier,
      tierOverride: this._tierOverride,
      gpuRenderer: this.cachedGpuRenderer,
      compileTimeMs: this.webgl?.compileTimeMs ?? 0,
      raySteps: profile.rayStepsCrystal,
      enableDust: profile.enableDust,
      enableScanlines: profile.enableScanlines,
      fps: Math.round(this.smoothFps),
      frameTimeMs: Number(this.smoothFrameMs.toFixed(2)),
      cols: this.cols,
      rows: this.rows,
      dpr: this.dpr,
      activeMorph: this.morphFromId,
      targetMorph: this.morphToId,
      blendProgress: Number(this.morphProgress.toFixed(2)),
      mode: this.paused ? 'paused' : this.mode,
      parallelCompile: this.webgl?.hasParallelCompile ?? false,
      programs: this.webgl?.getProgramTelemetry() ?? [],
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
