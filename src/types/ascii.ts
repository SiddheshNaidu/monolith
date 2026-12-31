export const ASCII_DENSITY_RAMP = '`.:-=+*#%@' as const;

export const ASCII_MORPH_IDS = [
  'shield',
  'wave',
  'nexus',
  'saarthirx',
  'kdg',
  'packet-flow',
  'lab-grid',
  'wordmark',
] as const;

export type AsciiMorphId = (typeof ASCII_MORPH_IDS)[number];

export type AsciiShaderKey = AsciiMorphId | 'intro';

export type AsciiProgramStatus = 'queued' | 'compiling' | 'ready' | 'error';

export interface AsciiProgramTelemetry {
  readonly key: AsciiShaderKey;
  readonly status: AsciiProgramStatus;
  readonly compileMs: number;
}

export type AsciiCanvasMode = 'active' | 'ambient' | 'paused';

export type AsciiRendererBackend = 'webgl2' | 'canvas2d' | 'none';

export type AsciiQualityTier = 'high' | 'balanced' | 'lite';

export type AsciiQualityOverride = 'auto' | AsciiQualityTier;

export interface AsciiQualityProfile {
  readonly tier: AsciiQualityTier;
  readonly dprCap: number;
  readonly desktopCellPx: number;
  readonly mobileCellPx: number;
  readonly rayStepsCrystal: number;
  readonly rayStepsTerrain: number;
  readonly rayStepsNexus: number;
  readonly enableDust: boolean;
  readonly enableScanlines: boolean;
}

export interface AsciiRouteProfile {
  readonly mode: AsciiCanvasMode;
  readonly opacity: number;
  readonly targetMorph: AsciiMorphId;
}

export interface AsciiEngineConfig {
  readonly ramp: string;
  readonly desktopCellPx: number;
  readonly mobileDensityScale: number;
  readonly mobileBreakpointPx: number;
  readonly crimsonBudgetMax: number;
  readonly fontRaceTimeoutMs: number;
}

export interface AsciiPointerState {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly active: boolean;
}

export interface AsciiIntroState {
  readonly active: boolean;
  readonly wormCrawl: number;      // 0..1 16 elliptical ASCII worms converge from top half into all 8 letters
  readonly letterReveal: number;   // 0..1 worms pour ASCII matter filling each letter block outward
  readonly letterBurp: number;     // 0..1 central spring burp emergence shockwave from SIDDHESH
  readonly crimsonSweep: number;   // 0..1 smooth crimson sweep across all 8 letters
  readonly blackHole: number;      // 0..1 black hole appears at bottom-right & sucks H->S in
  readonly bhRise: number;         // 0..1 black hole rises toward navbar, spins fast -> white hole
  readonly whiteHoleBurst: number; // 0..1 white hole erupts ASCII glyphs everywhere across hero
  readonly magnetPull: number;     // 0..1 hero crystal magnet pulls floating glyphs into monolith
}

export interface AsciiDebugSnapshot {
  readonly backend: AsciiRendererBackend;
  readonly tier: AsciiQualityTier;
  readonly tierOverride: AsciiQualityOverride;
  readonly gpuRenderer: string;
  readonly compileTimeMs: number;
  readonly raySteps: number;
  readonly enableDust: boolean;
  readonly enableScanlines: boolean;
  readonly fps: number;
  readonly frameTimeMs: number;
  readonly cols: number;
  readonly rows: number;
  readonly dpr: number;
  readonly activeMorph: AsciiMorphId;
  readonly targetMorph: AsciiMorphId;
  readonly blendProgress: number;
  readonly mode: AsciiCanvasMode;
  readonly parallelCompile: boolean;
  readonly programs: readonly AsciiProgramTelemetry[];
}
