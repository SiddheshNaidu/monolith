import {
  ASCII_DENSITY_RAMP,
  ASCII_MORPH_IDS,
  type AsciiEngineConfig,
  type AsciiMorphId,
  type AsciiQualityProfile,
} from '@/types/ascii';

export const ASCII_MORPH_INDEX: Record<AsciiMorphId, number> = {
  shield: 0,
  wave: 1,
  nexus: 2,
  saarthirx: 3,
  kdg: 4,
  'packet-flow': 5,
  'lab-grid': 6,
  wordmark: 7,
};

export const ASCII_MORPH_LABELS: Record<AsciiMorphId, string> = {
  shield: '01 3D Crystal Monolith',
  wave: '02 3D Terrain Mesh',
  nexus: '03 NeXus 3D Funnel',
  saarthirx: '04 SaarthiRX Waveform',
  kdg: '05 KDG 3D Graph',
  'packet-flow': '06 Packet Matrix',
  'lab-grid': '07 Lab Grid',
  wordmark: '08 SIDDHESH Wordmark',
};

export const DEFAULT_ASCII_CONFIG: AsciiEngineConfig = {
  ramp: ASCII_DENSITY_RAMP,
  desktopCellPx: 12, // Target ~8px width x ~12px height (~180-240 cols on 1440-1920px)
  mobileDensityScale: 0.78,
  mobileBreakpointPx: 768,
  crimsonBudgetMax: 0.02, // Strictly <= 2% screen budget
  fontRaceTimeoutMs: 400,
};

// Target ~8x12 fine typographic halftone proportions (IBM Plex Mono ~0.6-0.66)
export const GLYPH_ASPECT_RATIO = 8 / 12;
export const MAX_DPR = 1.75;

export const PALETTE_HEX = {
  canvas: '#0D0D0F',
  ink: '#EDEDEB',
  muted: '#8A8A93',
  crimson: '#D92638',
} as const;

export function isValidMorphId(value: string): value is AsciiMorphId {
  return (ASCII_MORPH_IDS as readonly string[]).includes(value);
}

/**
 * Computes exact device-pixel aligned cell dimensions for the active quality tier
 * so glyphs align crisply to the physical pixel grid with zero sub-pixel shimmer.
 */
export function computeAlignedCellMetrics(
  viewportWidthCss: number,
  viewportHeightCss: number,
  dprRaw: number,
  config: AsciiEngineConfig = DEFAULT_ASCII_CONFIG,
  profile?: AsciiQualityProfile,
): {
  readonly dpr: number;
  readonly canvasW: number;
  readonly canvasH: number;
  readonly cellW: number;
  readonly cellH: number;
  readonly cols: number;
  readonly rows: number;
} {
  const cap = profile?.dprCap ?? MAX_DPR;
  const dpr = Math.min(Math.max(dprRaw || 1, 1), cap);
  const canvasW = Math.max(1, Math.round(viewportWidthCss * dpr));
  const canvasH = Math.max(1, Math.round(viewportHeightCss * dpr));

  const isMobile = viewportWidthCss < config.mobileBreakpointPx;
  const targetCssCellH = profile
    ? isMobile
      ? profile.mobileCellPx
      : profile.desktopCellPx
    : config.desktopCellPx *
      (isMobile ? 1 / Math.sqrt(config.mobileDensityScale) : 1);

  const cellH = Math.max(10, Math.round(targetCssCellH * dpr));
  const cellW = Math.max(6, Math.round(cellH * GLYPH_ASPECT_RATIO));

  const cols = Math.max(1, Math.ceil(canvasW / cellW));
  const rows = Math.max(1, Math.ceil(canvasH / cellH));

  return { dpr, canvasW, canvasH, cellW, cellH, cols, rows };
}
