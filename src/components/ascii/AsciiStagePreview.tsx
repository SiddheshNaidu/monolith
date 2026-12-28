'use client';

import { useState } from 'react';
import { AsciiCanvas } from '@/components/ascii/AsciiCanvas';
import { AsciiDebugOverlay } from '@/components/ascii/AsciiDebugOverlay';
import type { AsciiEngineController } from '@/lib/ascii/engine';

/**
 * Temporary Phase 2 standalone stage for visual QA via `?debug=ascii`.
 * Replaced by the unified gsap.ticker + Lenis shell in Phase 3 and homepage sections in Phase 4.
 */
export function AsciiStagePreview() {
  const [engine, setEngine] = useState<AsciiEngineController | null>(null);

  return (
    <>
      <AsciiCanvas
        initialMorph="shield"
        initialOpacity={1}
        externalDriver={false}
        onEngineReady={setEngine}
      />
      <AsciiDebugOverlay engine={engine} />
    </>
  );
}
