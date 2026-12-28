import { ASCII_DENSITY_RAMP } from '@/types/ascii';

const BAYER_4X4: readonly number[] = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5,
];

const PALETTE = {
  bg: '#0D0D0F',
  ink: '#EDEDEB',
  muted: '#8A8A93',
  crimson: '#D92638',
} as const;

export interface AsciiFrameOptions {
  readonly cellW: number;
  readonly cellH: number;
  readonly crimsonEdgeThreshold: number;
  readonly maxCrimsonRatio: number;
}

export interface AsciiFramePointer {
  readonly x: number;
  readonly y: number;
  readonly energy: number;
}

export const DEFAULT_ASCII_FRAME_OPTIONS: AsciiFrameOptions = {
  cellW: 7,
  cellH: 11,
  crimsonEdgeThreshold: 0.36,
  maxCrimsonRatio: 0.02,
};

export interface AsciiGridSnapshot {
  readonly cols: number;
  readonly rows: number;
  readonly cellW: number;
  readonly cellH: number;
  readonly luma: Float32Array;
  readonly edge: Float32Array;
}

/**
 * Samples a source HTMLCanvasElement or HTMLImageElement into normalized cell
 * luminance + Sobel-lite gradient edge buffers matching the target viewport grid.
 */
export function sampleSourceToAsciiGrid(
  source: HTMLCanvasElement | HTMLImageElement,
  cssWidth: number,
  cssHeight: number,
  options: AsciiFrameOptions = DEFAULT_ASCII_FRAME_OPTIONS,
): AsciiGridSnapshot {
  const cellW = Math.max(5, options.cellW);
  const cellH = Math.max(8, options.cellH);
  const cols = Math.max(1, Math.floor(cssWidth / cellW));
  const rows = Math.max(1, Math.floor(cssHeight / cellH));

  const sampleCanvas = document.createElement('canvas');
  sampleCanvas.width = cols;
  sampleCanvas.height = rows;
  const sCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });

  const total = cols * rows;
  const luma = new Float32Array(total);
  const edge = new Float32Array(total);

  if (!sCtx) {
    return { cols, rows, cellW, cellH, luma, edge };
  }

  // Cover-fit source into sampling grid so screenshots preserve aspect ratio
  const srcW = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const srcH = source instanceof HTMLImageElement ? source.naturalHeight : source.height;

  sCtx.fillStyle = PALETTE.bg;
  sCtx.fillRect(0, 0, cols, rows);

  if (srcW > 0 && srcH > 0) {
    const targetAspect = cols / rows;
    const srcAspect = srcW / srcH;

    let sx = 0;
    let sy = 0;
    let sw = srcW;
    let sh = srcH;

    if (srcAspect > targetAspect) {
      sw = srcH * targetAspect;
      sx = (srcW - sw) * 0.5;
    } else if (srcAspect < targetAspect) {
      sh = srcW / targetAspect;
      sy = (srcH - sh) * 0.5;
    }

    sCtx.drawImage(source, sx, sy, sw, sh, 0, 0, cols, rows);
  }

  const imageData = sCtx.getImageData(0, 0, cols, rows).data;

  // Compute perceptual luminance normalized over background baseline (#0D0D0F ~ 0.052)
  for (let i = 0; i < total; i += 1) {
    const base = i * 4;
    const r = (imageData[base] ?? 0) / 255;
    const g = (imageData[base + 1] ?? 0) / 255;
    const b = (imageData[base + 2] ?? 0) / 255;
    const raw = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    luma[i] = Math.min(1, Math.max(0, (raw - 0.055) / 0.88));
  }

  // Compute gradient magnitude for structural edge highlighting
  for (let y = 0; y < rows; y += 1) {
    const yUp = Math.max(0, y - 1);
    const yDown = Math.min(rows - 1, y + 1);
    for (let x = 0; x < cols; x += 1) {
      const xLeft = Math.max(0, x - 1);
      const xRight = Math.min(cols - 1, x + 1);

      const gx = (luma[y * cols + xRight] ?? 0) - (luma[y * cols + xLeft] ?? 0);
      const gy = (luma[yDown * cols + x] ?? 0) - (luma[yUp * cols + x] ?? 0);
      edge[y * cols + x] = Math.min(1, Math.hypot(gx, gy));
    }
  }

  return { cols, rows, cellW, cellH, luma, edge };
}

/**
 * Renders one crisp DPR-scaled frame of the 10-step ASCII luminance pass
 * with 4x4 Bayer ordered dithering, strictly budgeted crimson edge accents,
 * optional horizontal scanline reveal, and interactive pointer wake.
 */
export function renderAsciiGridFrame(
  ctx: CanvasRenderingContext2D,
  grid: AsciiGridSnapshot,
  cssWidth: number,
  cssHeight: number,
  dpr: number,
  revealProgress: number,
  pointer: AsciiFramePointer,
  fontFamily = '"IBM Plex Mono", ui-monospace, SFMono-Regular, monospace',
  options: AsciiFrameOptions = DEFAULT_ASCII_FRAME_OPTIONS,
): void {
  const { cols, rows, cellW, cellH, luma, edge } = grid;
  const rampLen = ASCII_DENSITY_RAMP.length;

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = PALETTE.bg;
  ctx.fillRect(0, 0, cssWidth, cssHeight);

  const offsetX = Math.floor((cssWidth - cols * cellW) * 0.5);
  const offsetY = Math.floor((cssHeight - rows * cellH) * 0.5);

  const fontSize = Math.max(9, Math.round(cellH * 0.92));
  ctx.font = `400 ${fontSize}px ${fontFamily}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';

  const maxCrimsonCells = Math.max(4, Math.floor(cols * rows * options.maxCrimsonRatio));
  let crimsonUsed = 0;

  const revealCols = Math.ceil(revealProgress * cols);
  const pointerActive = pointer.energy > 0.02;
  const wakeRadiusSq = 92 * 92;

  for (let y = 0; y < rows; y += 1) {
    const drawY = offsetY + y * cellH + cellH * 0.5;
    const bayerRow = (y & 3) * 4;

    for (let x = 0; x < cols; x += 1) {
      if (revealProgress < 1 && x > revealCols) {
        continue;
      }

      const idx = y * cols + x;
      let val = luma[idx] ?? 0;
      const e = edge[idx] ?? 0;

      const drawX = offsetX + x * cellW + cellW * 0.5;

      // Localized pointer ripple boosts nearby luminance & edge energy cleanly
      let wakeBoost = 0;
      if (pointerActive) {
        const dx = drawX - pointer.x;
        const dy = drawY - pointer.y;
        const distSq = dx * dx + dy * dy;
        if (distSq < wakeRadiusSq) {
          const falloff = 1 - Math.sqrt(distSq) / 92;
          wakeBoost = falloff * falloff * pointer.energy;
          val = Math.min(1, val + wakeBoost * 0.52);
        }
      }

      // Skip empty background cells so pure matte obsidian #0D0D0F breathes cleanly
      if (val < 0.045 && e < 0.09 && wakeBoost < 0.14) {
        continue;
      }

      // 4x4 Bayer ordered dithering avoids flat luminance bands
      const bayerRaw = BAYER_4X4[bayerRow + (x & 3)] ?? 0;
      const bayerShift = (bayerRaw / 16 - 0.5) * 0.14;
      const dithered = Math.min(0.999, Math.max(0, Math.max(val, e * 0.85) + bayerShift));

      const glyphIdx = Math.min(rampLen - 1, Math.max(0, Math.floor(dithered * rampLen)));
      const glyph = ASCII_DENSITY_RAMP[glyphIdx] ?? '.';

      if (glyph === ' ') continue;

      const isFrontier = revealProgress < 1 && x >= Math.max(0, revealCols - 2);
      const isStrongEdge = e >= options.crimsonEdgeThreshold && (x + y) % 2 === 0;
      const isWakeCore = wakeBoost > 0.42;

      if ((isFrontier || isStrongEdge || isWakeCore) && crimsonUsed < maxCrimsonCells) {
        ctx.fillStyle = PALETTE.crimson;
        crimsonUsed += 1;
      } else if (dithered >= 0.56 || e >= 0.28) {
        ctx.fillStyle = PALETTE.ink;
      } else {
        ctx.fillStyle = PALETTE.muted;
      }

      ctx.fillText(glyph, drawX, drawY);
    }
  }

  ctx.restore();
}
