import type { AsciiQualityProfile, AsciiQualityTier } from '@/types/ascii';

interface NavigatorWithHints extends Navigator {
  readonly deviceMemory?: number;
  readonly connection?: {
    readonly saveData?: boolean;
    readonly effectiveType?: string;
  };
}

export const ASCII_QUALITY_PROFILES: Record<AsciiQualityTier, AsciiQualityProfile> = {
  high: {
    tier: 'high',
    dprCap: 1.75,
    desktopCellPx: 12, // ~8x12px CSS cell target
    mobileCellPx: 8,   // ~60-76 cols on 375-430px so 8-letter ASCII wordmark stays crisp
    rayStepsCrystal: 36,
    rayStepsTerrain: 28,
    rayStepsNexus: 20,
    enableDust: true,
    enableScanlines: true,
  },
  balanced: {
    tier: 'balanced',
    dprCap: 1.5,
    desktopCellPx: 15, // ~10x15px CSS cell target
    mobileCellPx: 9,   // ~60-65 cols on 375-430px (~8 cols/letter for crisp ASCII wordmark)
    rayStepsCrystal: 24,
    rayStepsTerrain: 24,
    rayStepsNexus: 16,
    enableDust: true,
    enableScanlines: true,
  },
  lite: {
    tier: 'lite',
    dprCap: 1,
    desktopCellPx: 18, // ~12x18px CSS cell target
    mobileCellPx: 10,  // ~54-60 cols on 375-430px so ASCII wordmark remains readable
    rayStepsCrystal: 18,
    rayStepsTerrain: 16,
    rayStepsNexus: 14,
    enableDust: false,
    enableScanlines: false,
  },
};

const SOFTWARE_RENDERER_RE =
  /swiftshader|llvmpipe|software|basic render driver|microsoft basic|subzero/i;

const INTEGRATED_LAPTOP_RE =
  /intel.*(hd|uhd|iris)|apple m[12]\b|mali-g|adreno [1-6]/i;

export function isSoftwareRenderer(gpuRenderer?: string): boolean {
  const renderer = gpuRenderer ?? '';
  return SOFTWARE_RENDERER_RE.test(renderer) || /^canvas2d/i.test(renderer);
}

export function readUnmaskedGpuRenderer(gl: WebGL2RenderingContext | null): string {
  if (!gl) return 'Canvas2D';
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      const value = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
      if (typeof value === 'string' && value.length > 0) {
        return value;
      }
    }
    const fallback = gl.getParameter(gl.RENDERER);
    return typeof fallback === 'string' && fallback.length > 0 ? fallback : 'WebGL2';
  } catch {
    return 'WebGL2';
  }
}

export function isVerySlowNetworkConnection(): boolean {
  if (typeof navigator === 'undefined') return false;
  const conn = (navigator as NavigatorWithHints).connection;
  if (!conn) return false;
  if (conn.saveData === true) return true;
  const et = conn.effectiveType;
  return et === 'slow-2g' || et === '2g';
}

export function detectHardwareQualityTier(gpuRenderer?: string): AsciiQualityTier {
  if (typeof navigator === 'undefined') return 'balanced';

  const nav = navigator as NavigatorWithHints;
  const cores = typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : 8;
  const memory = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : 8;
  const renderer = gpuRenderer ?? '';

  if (isSoftwareRenderer(renderer)) {
    return 'lite';
  }

  if (cores <= 4 || memory <= 4) {
    return 'lite';
  }

  if (typeof window !== 'undefined') {
    const isNarrow = window.innerWidth < 768;
    const isTouch = window.matchMedia('(pointer: coarse)').matches;
    if (isNarrow && isTouch) {
      return 'balanced';
    }
  }

  if (INTEGRATED_LAPTOP_RE.test(renderer) || cores <= 6) {
    return 'balanced';
  }

  return 'high';
}

/**
 * Tight intro-bypass heuristic: skips the intro ONLY for reduced-motion,
 * repeat sessionStorage visits, saveData / slow-2g / 2g connections, or
 * software WebGL renderers (SwiftShader / llvmpipe / Canvas2D fallback).
 * Devices with <=4 cores, <=4GB RAM, or 3g still see the intro on a
 * downgraded rendering tier.
 */
export function shouldBypassIntroForDevice(gpuRenderer?: string): boolean {
  if (typeof window === 'undefined') return false;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return true;
  }
  try {
    if (window.sessionStorage.getItem('sid-intro-seen') === '1') {
      return true;
    }
  } catch {
    // Ignore storage access errors in private browsing
  }
  if (isVerySlowNetworkConnection()) {
    return true;
  }
  if (gpuRenderer && isSoftwareRenderer(gpuRenderer)) {
    return true;
  }
  return false;
}

export function markIntroSeen(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem('sid-intro-seen', '1');
  } catch {
    // Ignore storage quota/privacy errors
  }
}

export function stepDownQualityTier(tier: AsciiQualityTier): AsciiQualityTier {
  if (tier === 'high') return 'balanced';
  if (tier === 'balanced') return 'lite';
  return 'lite';
}
