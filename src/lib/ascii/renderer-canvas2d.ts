import { PALETTE_HEX } from '@/lib/ascii/constants';
import {
  blendDispersion,
  evaluateFieldCpu,
  hash21,
} from '@/lib/ascii/field-cpu';
import type { WebGL2FrameParams } from '@/lib/ascii/renderer-webgl2';
import { ASCII_DENSITY_RAMP } from '@/types/ascii';

/**
 * Software 2D Canvas fallback preserving the exact visual vocabulary when WebGL2
 * is unavailable or context recovery fails.
 */
export class AsciiCanvas2DRenderer {
  private readonly ctx: CanvasRenderingContext2D | null;
  private wordmarkData: ImageData | null = null;
  private wordmarkW = 0;
  private wordmarkH = 0;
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

  private sampleWordmark = (u: number, v: number): number => {
    if (!this.wordmarkData || this.wordmarkW === 0 || this.wordmarkH === 0) {
      return 0;
    }
    const x = Math.min(this.wordmarkW - 1, Math.max(0, Math.floor(u * this.wordmarkW)));
    const y = Math.min(this.wordmarkH - 1, Math.max(0, Math.floor(v * this.wordmarkH)));
    const idx = (y * this.wordmarkW + x) * 4;
    return (this.wordmarkData.data[idx] ?? 0) / 255;
  };

  render(frame: WebGL2FrameParams): void {
    if (this.disposed || !this.ctx) return;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, frame.canvasW, frame.canvasH);
    if (frame.opacity <= 0.001) return;

    const cols = Math.ceil(frame.canvasW / frame.cellW);
    const rows = Math.ceil(frame.canvasH / frame.cellH);
    const aspect = frame.canvasW / Math.max(frame.canvasH, 1);
    const fontSize = Math.max(8, Math.round(frame.cellH * 0.78));
    const t = frame.reducedMotion ? 0 : frame.timeSec;
    const dispersion =
      frame.morphFrom !== frame.morphTo ? blendDispersion(frame.morphProgress) : 0;

    ctx.font = `400 ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const rampLen = ASCII_DENSITY_RAMP.length;

    for (let row = 0; row < rows; row += 1) {
      const py = ((row + 0.5) * frame.cellH) / frame.canvasH;
      const uvY = 1 - py; // match WebGL bottom-up UV space
      const worldY = (uvY - 0.5) * 2;
      const drawY = Math.round(row * frame.cellH + frame.cellH * 0.52);

      for (let col = 0; col < cols; col += 1) {
        const uvX = ((col + 0.5) * frame.cellW) / frame.canvasW;
        const worldX = (uvX - 0.5) * aspect * 2;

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
        const fTo =
          frame.morphFrom === frame.morphTo
            ? fFrom
            : evaluateFieldCpu(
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

        let luma = fFrom.luma + (fTo.luma - fFrom.luma) * frame.morphProgress;
        if (dispersion > 0.05 && !frame.reducedMotion) {
          const noise = hash21(col + Math.floor(t * 12) * 0.37, row);
          luma = luma + (noise - 0.5) * 0.55 * dispersion;
        }

        let crimson = frame.morphProgress < 0.5 ? fFrom.crimson : fTo.crimson;

        if (frame.pointerActive > 0.35 && !frame.reducedMotion) {
          const ptrX = (frame.pointerX - 0.5) * aspect * 2;
          const ptrY = (frame.pointerY - 0.5) * 2;
          const velMag = Math.hypot(frame.pointerVelX, frame.pointerVelY);
          const radius = Math.min(0.28, 0.16 + velMag * 0.12);
          if (Math.hypot(worldX - ptrX, worldY - ptrY) <= radius) {
            luma = Math.min(1, luma + 0.25);
            if (luma > 0.58) {
              crimson = true;
            }
          }
        }

        if (luma < 0.06) continue;
        const bucket = Math.min(
          rampLen - 1,
          Math.max(0, Math.floor(((luma - 0.06) / 0.94) * rampLen)),
        );
        const ch = ASCII_DENSITY_RAMP[bucket] ?? '.';

        ctx.globalAlpha = Math.min(1, (0.28 + luma * 0.82) * frame.opacity);
        ctx.fillStyle = crimson
          ? PALETTE_HEX.crimson
          : luma > 0.58
            ? PALETTE_HEX.ink
            : PALETTE_HEX.muted;

        const drawX = Math.round(col * frame.cellW + frame.cellW * 0.5);
        ctx.fillText(ch, drawX, drawY);
      }
    }

    ctx.globalAlpha = 1;
  }

  dispose(): void {
    this.disposed = true;
    this.wordmarkData = null;
  }
}
