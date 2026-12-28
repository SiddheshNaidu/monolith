import { ASCII_DENSITY_RAMP } from '@/types/ascii';

export interface GlyphAtlasResult {
  readonly canvas: HTMLCanvasElement;
  readonly glyphCount: number;
  readonly slotW: number;
  readonly slotH: number;
  readonly padPx: number;
  readonly usesLoadedFont: boolean;
}

const FONT_FAMILY_TARGET = 'IBM Plex Mono';
const FONT_FALLBACK_STACK =
  '"IBM Plex Mono", "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

/**
 * Generates a high-resolution padded horizontal sprite atlas (pure white glyphs
 * on transparent background). Explicit padding per slot eliminates neighbor
 * bleeding under linear filtering — completely fixing edge/corner dot artifacts.
 */
export function buildGlyphAtlas(
  cellW: number,
  cellH: number,
  ramp: string = ASCII_DENSITY_RAMP,
  usesLoadedFont = false,
): GlyphAtlasResult {
  const glyphCount = ramp.length;
  // Supersample small cells so curves stay crisp when tinted against #0D0D0F
  const scale = cellH < 24 ? 2 : 1;
  const padPx = 2 * scale;
  const innerW = Math.max(8, Math.round(cellW) * scale);
  const innerH = Math.max(12, Math.round(cellH) * scale);
  const slotW = innerW + padPx * 2;
  const slotH = innerH + padPx * 2;

  const canvas = document.createElement('canvas');
  canvas.width = slotW * glyphCount;
  canvas.height = slotH;

  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) {
    return {
      canvas,
      glyphCount,
      slotW,
      slotH,
      padPx,
      usesLoadedFont,
    };
  }

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Tightly fitted font size for crisp halftone glyph coverage inside ~8x12 cells
  const fontSizePx = Math.max(10, Math.round(innerH * 0.92));
  ctx.font = `500 ${fontSizePx}px ${FONT_FALLBACK_STACK}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const baselineY = Math.round(padPx + innerH * 0.53);

  for (let i = 0; i < glyphCount; i += 1) {
    const ch = ramp[i] ?? ' ';
    const centerX = Math.round(i * slotW + slotW * 0.5);
    ctx.fillText(ch, centerX, baselineY);
  }

  return {
    canvas,
    glyphCount,
    slotW,
    slotH,
    padPx,
    usesLoadedFont,
  };
}

export async function waitForMonoFont(timeoutMs: number): Promise<boolean> {
  if (typeof document === 'undefined' || !('fonts' in document)) {
    return false;
  }

  const loadPromise = document.fonts
    .load(`500 18px "${FONT_FAMILY_TARGET}"`)
    .then((loaded) => loaded.length > 0)
    .catch(() => false);

  const timeoutPromise = new Promise<boolean>((resolve) => {
    window.setTimeout(() => resolve(false), timeoutMs);
  });

  return Promise.race([loadPromise, timeoutPromise]);
}
