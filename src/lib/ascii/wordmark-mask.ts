const WORDMARK_FONT_TARGET = 'IBM Plex Mono';
const WORDMARK_FONT_STACK =
  '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

export interface WordmarkMaskResult {
  readonly canvas: HTMLCanvasElement;
  readonly width: number;
  readonly height: number;
  readonly usesLoadedFont: boolean;
  /** Exact normalized horizontal UV edges [start0, end0/start1, ..., end7] (length = 9 for 8 chars). */
  readonly letterEdges: readonly number[];
}

/**
 * Supersampled high-res offscreen mask for `SIDDHESH` wordmark (white on black),
 * plus exact per-character UV boundaries measured via `ctx.measureText` so sequential
 * letter-by-letter ASCII reveals stay mathematically accurate across all viewports.
 * Uses loaded weight `500` (with subtle stroke thickening) so zero extra 600/700 font
 * downloads are triggered on cold loads.
 */
export function buildWordmarkMask(
  text: string,
  targetWidth = 1600,
  targetHeight = 400,
  usesLoadedFont = false,
): WordmarkMaskResult {
  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const fallbackEdges: number[] = Array.from({ length: 9 }, (_, i) => i / 8);

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return {
      canvas,
      width: targetWidth,
      height: targetHeight,
      usesLoadedFont,
      letterEdges: fallbackEdges,
    };
  }

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, targetWidth, targetHeight);

  const label = text.toUpperCase();
  const maxInkWidth = targetWidth * 0.96;
  let fontSize = Math.round(targetHeight * 0.84);

  ctx.font = `500 ${fontSize}px ${WORDMARK_FONT_STACK}`;
  let measured = ctx.measureText(label).width;
  if (measured > maxInkWidth && measured > 0) {
    fontSize = Math.max(36, Math.floor((fontSize * maxInkWidth) / measured));
    ctx.font = `500 ${fontSize}px ${WORDMARK_FONT_STACK}`;
    measured = ctx.measureText(label).width;
  }

  const startX = (targetWidth - measured) * 0.5;
  const letterEdges: number[] = [];
  const count = Math.min(8, label.length);

  for (let i = 0; i <= count; i += 1) {
    const prefixW = i === 0 ? 0 : ctx.measureText(label.slice(0, i)).width;
    letterEdges.push(Math.min(1, Math.max(0, (startX + prefixW) / targetWidth)));
  }
  while (letterEdges.length < 9) {
    letterEdges.push(1);
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(2, Math.round(fontSize * 0.028));
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeText(label, targetWidth * 0.5, targetHeight * 0.53);
  ctx.fillText(label, targetWidth * 0.5, targetHeight * 0.53);

  return {
    canvas,
    width: targetWidth,
    height: targetHeight,
    usesLoadedFont,
    letterEdges,
  };
}

export async function waitForDisplayFont(timeoutMs: number): Promise<boolean> {
  if (typeof document === 'undefined' || !('fonts' in document)) {
    return false;
  }

  const loadPromise = document.fonts
    .load(`500 120px "${WORDMARK_FONT_TARGET}"`)
    .then((loaded) => loaded.length > 0)
    .catch(() => false);

  const timeoutPromise = new Promise<boolean>((resolve) => {
    window.setTimeout(() => resolve(false), timeoutMs);
  });

  return Promise.race([loadPromise, timeoutPromise]);
}
