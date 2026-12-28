import type { AsciiMorphId, AsciiRouteProfile } from '@/types/ascii';

/**
 * Single source of truth for the 8-target homepage ASCII morph choreography
 * and sub-route canvas profiles. Easily adjustable without touching shaders or layout.
 */
export interface MorphBeat {
  readonly id: AsciiMorphId;
  readonly label: string;
  readonly startPct: number;
  readonly endPct: number;
  readonly opacity: number;
}

export const HOMEPAGE_MORPH_CHAIN: readonly MorphBeat[] = [
  { id: 'shield', label: '01 // Hero Crystal Monolith', startPct: 0, endPct: 16, opacity: 1.0 },
  { id: 'wave', label: '02 // Profile Terrain Mesh', startPct: 16, endPct: 36, opacity: 0.46 },
  { id: 'nexus', label: '03.1 // NeXus Funnel', startPct: 36, endPct: 50, opacity: 0.9 },
  { id: 'saarthirx', label: '03.2 // SaarthiRX Waveform', startPct: 50, endPct: 64, opacity: 0.9 },
  { id: 'kdg', label: '03.3 // KDG 3D Graph', startPct: 64, endPct: 76, opacity: 0.9 },
  { id: 'packet-flow', label: 'Bridge // Packet Matrix', startPct: 76, endPct: 84, opacity: 0.45 },
  { id: 'lab-grid', label: '04 // Lab Ambient Grid', startPct: 84, endPct: 92, opacity: 0.16 },
  { id: 'wordmark', label: '05 // SIDDHESH Wordmark', startPct: 92, endPct: 100, opacity: 0.95 },
];

export const PRELOADER_CONFIG = {
  durationMs: 620, // Hard-budgeted under 800ms per PRD §4.1
  bootMorph: 'lab-grid' as AsciiMorphId,
  targetMorph: 'shield' as AsciiMorphId,
  bootOpacity: 0.25,
  targetOpacity: 1.0,
} as const;

export const PROJECT_MORPH_MAP: Record<string, AsciiMorphId> = {
  nexus: 'nexus',
  saarthirx: 'saarthirx',
  kdg: 'kdg',
};

/**
 * Resolves canvas behavior cleanly on every App Router pathname.
 */
export function resolveRouteProfile(pathname: string): AsciiRouteProfile {
  if (pathname === '/') {
    return { mode: 'active', opacity: 1.0, targetMorph: 'shield' };
  }

  if (pathname.startsWith('/work/')) {
    const slug = pathname.replace('/work/', '').split('/')[0] ?? '';
    const projectMorph = PROJECT_MORPH_MAP[slug] ?? 'shield';
    return { mode: 'ambient', opacity: 0.08, targetMorph: projectMorph };
  }

  if (pathname === '/lab') {
    return { mode: 'ambient', opacity: 0.08, targetMorph: 'packet-flow' };
  }

  if (pathname.startsWith('/lab/')) {
    return { mode: 'paused', opacity: 0, targetMorph: 'lab-grid' };
  }

  return { mode: 'ambient', opacity: 0.08, targetMorph: 'lab-grid' };
}
