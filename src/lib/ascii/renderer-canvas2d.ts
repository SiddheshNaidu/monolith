import { PALETTE_HEX } from '@/lib/ascii/constants';
import {
  blendDispersion,
  evaluateFieldCpu,
  hash21,
} from '@/lib/ascii/field-cpu';
import type { WebGL2FrameParams } from '@/lib/ascii/renderer-webgl2';
import { ASCII_DENSITY_RAMP } from '@/types/ascii';

const MAX_COLS_DESKTOP = 60;
const MAX_ROWS_DESKTOP = 30;
const MAX_COLS_MOBILE = 35;
const MAX_ROWS_MOBILE = 22;
const TARGET_FALLBACK_INTERVAL_MS = 32; // ~30 fps throttle

/**
 * Software 2D Canvas fallback preserving the exact visual vocabulary when WebGL2
 * is unavailable or context recovery fails.
 * - Caps grid density (<= 60x30 desktop, <= 35x22 mobile)
 * - Throttles live redraws to ~30fps
 * - Stamps pre-rendered glyph sprites via drawImage() (zero live fillText per frame!)
 */
export class AsciiCanvas2DRenderer {
  private readonly ctx: CanvasRenderingContext2D | null;
  private wordmarkData: ImageData | null = null;
  private wordmarkW = 0;
  private wordmarkH = 0;

  private spriteSheet: HTMLCanvasElement | null = null;
  private spriteW = 0;
  private spriteH = 0;
  private spriteFontLoaded = false;

  private lastDrawMs = -Infinity;
  private clearedWhenHidden = false;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d', { alpha: true });
  }

  uploadWordmark(source: HTMLCanvasElement): void {
    if (this.disposed) return;
    const tempCtx = source.getContext('2d', { willReadFrequently: true });
    if (!tempCtx) return;
    this.wordmarkW = source.width;
    this.wordmarkH = source.height;
    this.wordmarkData = tempCtx.getImageData(0, 0, source.width, source.height);
  }

  private ensureSpriteSheet(
    slotW: number,
    slotH: number,
    usesLoadedFont: boolean,
  ): void {
    if (
      this.spriteSheet &&
      this.spriteW === slotW &&
      this.spriteH === slotH &&
      (!usesLoadedFont || this.spriteFontLoaded)
    ) {
      return;
    }

    const rampLen = ASCII_DENSITY_RAMP.length;
    const canvas = document.createElement('canvas');
    canvas.width = slotW * rampLen;
    canvas.height = slotH * 3; // Row 0: muted, Row 1: ink, Row 2: crimson
    const sCtx = canvas.getContext('2d', { alpha: true });
    if (!sCtx) return;

    const fontSize = Math.max(9, Math.round(slotH * 0.82));
    sCtx.font = `400 ${fontSize}px "IBM Plex Mono", ui-monospace, SFMono-Regular, monospace`;
    sCtx.textAlign = 'center';
    sCtx.textBaseline = 'middle';

    const colors: readonly string[] = [
      PALETTE_HEX.muted,
      PALETTE_HEX.ink,
      PALETTE_HEX.crimson,
    ];

    for (let row = 0; row < 3; row += 1) {
      sCtx.fillStyle = colors[row] ?? PALETTE_HEX.ink;
      const cy = Math.round(row * slotH + slotH * 0.52);
      for (let i = 0; i < rampLen; i += 1) {
        const ch = ASCII_DENSITY_RAMP[i] ?? ' ';
        const cx = Math.round(i * slotW + slotW * 0.5);
        sCtx.fillText(ch, cx, cy);
      }
    }

    this.spriteSheet = canvas;
    this.spriteW = slotW;
    this.spriteH = slotH;
    this.spriteFontLoaded = usesLoadedFont;
  }

  private sampleWordmark = (u: number, v: number): number => {
    if (!this.wordmarkData || this.wordmarkW === 0 || this.wordmarkH === 0) {
      return 0;
    }
    const x = Math.min(
      this.wordmarkW - 1,
      Math.max(0, Math.floor(u * this.wordmarkW)),
    );
    const y = Math.min(
      this.wordmarkH - 1,
      Math.max(0, Math.floor(v * this.wordmarkH)),
    );
    const idx = (y * this.wordmarkW + x) * 4;
    return (this.wordmarkData.data[idx] ?? 0) / 255;
  };

  render(frame: WebGL2FrameParams, force = false): boolean {
    if (this.disposed || !this.ctx) return false;
    const ctx = this.ctx;

    if (frame.opacity <= 0.001) {
      if (!this.clearedWhenHidden) {
        ctx.clearRect(0, 0, frame.canvasW, frame.canvasH);
        this.clearedWhenHidden = true;
      }
      return false;
    }
    this.clearedWhenHidden = false;

    const nowMs = performance.now();
    if (
      !force &&
      !frame.reducedMotion &&
      nowMs - this.lastDrawMs < TARGET_FALLBACK_INTERVAL_MS
    ) {
      return false;
    }
    this.lastDrawMs = nowMs;

    ctx.clearRect(0, 0, frame.canvasW, frame.canvasH);

    const isMobile = frame.canvasW < 768;
    const maxCols = isMobile ? MAX_COLS_MOBILE : MAX_COLS_DESKTOP;
    const maxRows = isMobile ? MAX_ROWS_MOBILE : MAX_ROWS_DESKTOP;

    const cols = Math.min(maxCols, Math.max(1, frame.cols));
    const rows = Math.min(maxRows, Math.max(1, frame.rows));
    const drawCellW = frame.canvasW / cols;
    const drawCellH = frame.canvasH / rows;
    const spriteW = Math.max(8, Math.round(drawCellW));
    const spriteH = Math.max(12, Math.round(drawCellH));

    this.ensureSpriteSheet(spriteW, spriteH, true);
    const sheet = this.spriteSheet;
    if (!sheet) return false;

    const aspect = frame.canvasW / Math.max(frame.canvasH, 1);
    const t = frame.reducedMotion ? 0 : frame.timeSec;
    const prog = Math.min(1, Math.max(0, frame.morphProgress));
    const onlyFrom = frame.morphFrom === frame.morphTo || prog <= 0.001;
    const onlyTo = !onlyFrom && prog >= 0.999;
    const dispersion = !onlyFrom && !onlyTo ? blendDispersion(prog) : 0;
    const rampLen = ASCII_DENSITY_RAMP.length;

    const ptrActive = frame.pointerActive > 0.35 && !frame.reducedMotion;
    const ptrX = (frame.pointerX - 0.5) * aspect * 2;
    const ptrY = (frame.pointerY - 0.5) * 2;
    const velMag = Math.hypot(frame.pointerVelX, frame.pointerVelY);
    const ptrRadius = Math.min(0.28, 0.16 + velMag * 0.12);

    for (let row = 0; row < rows; row += 1) {
      const py = (row + 0.5) / rows;
      const uvY = 1 - py;
      const worldY = (uvY - 0.5) * 2;
      const destY = Math.floor(row * drawCellH);

      for (let col = 0; col < cols; col += 1) {
        const uvX = (col + 0.5) / cols;
        const worldX = (uvX - 0.5) * aspect * 2;

        let luma: number;
        let crimson: boolean;

        if (onlyFrom) {
          const f = evaluateFieldCpu(
            frame.morphFrom,
            worldX,
            worldY,
            uvX,
            uvY,
            col,
            row,
            t,
            aspect,
            this.sampleWordmark,
          );
          luma = f.luma;
          crimson = f.crimson;
        } else if (onlyTo) {
          const f = evaluateFieldCpu(
            frame.morphTo,
            worldX,
            worldY,
            uvX,
            uvY,
            col,
            row,
            t,
            aspect,
            this.sampleWordmark,
          );
          luma = f.luma;
          crimson = f.crimson;
        } else {
          const fFrom = evaluateFieldCpu(
            frame.morphFrom,
            worldX,
            worldY,
            uvX,
            uvY,
            col,
            row,
            t,
            aspect,
            this.sampleWordmark,
          );
          const fTo = evaluateFieldCpu(
            frame.morphTo,
            worldX,
            worldY,
            uvX,
            uvY,
            col,
            row,
            t,
            aspect,
            this.sampleWordmark,
          );
          luma = fFrom.luma + (fTo.luma - fFrom.luma) * prog;
          crimson = prog < 0.5 ? fFrom.crimson : fTo.crimson;
          if (dispersion > 0.05 && !frame.reducedMotion) {
            const noise = hash21(col + Math.floor(t * 12) * 0.37, row);
            luma += (noise - 0.5) * 0.55 * dispersion;
          }
        }

        if (ptrActive && Math.hypot(worldX - ptrX, worldY - ptrY) <= ptrRadius) {
          luma = Math.min(1, luma + 0.25);
          if (luma > 0.58) crimson = true;
        }

        if (luma < 0.06) continue;
        const bucket = Math.min(
          rampLen - 1,
          Math.max(0, Math.floor(((luma - 0.06) / 0.94) * rampLen)),
        );
        const colorRow = crimson ? 2 : luma > 0.58 ? 1 : 0;

        ctx.globalAlpha = Math.min(1, (0.28 + luma * 0.82) * frame.opacity);
        ctx.drawImage(
          sheet,
          bucket * spriteW,
          colorRow * spriteH,
          spriteW,
          spriteH,
          Math.floor(col * drawCellW),
          destY,
          Math.ceil(drawCellW),
          Math.ceil(drawCellH),
        );
      }
    }

    ctx.globalAlpha = 1;
    return true;
  }

  dispose(): void {
    this.disposed = true;
    this.wordmarkData = null;
    this.spriteSheet = null;
  }
}
