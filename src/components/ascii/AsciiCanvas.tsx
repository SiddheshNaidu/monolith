'use client';

import { useEffect, useRef, useState } from 'react';
import {
  AsciiEngine,
  type AsciiEngineController,
} from '@/lib/ascii/engine';
import type { AsciiMorphId } from '@/types/ascii';

export interface AsciiCanvasProps {
  readonly initialMorph?: AsciiMorphId;
  readonly initialOpacity?: number;
  /**
   * Set true in Phase 3+ when gsap.ticker owns the single unified RAF loop.
   * When false (Phase 2 standalone QA), AsciiCanvas runs a single clean RAF loop.
   */
  readonly externalDriver?: boolean;
  readonly className?: string;
  readonly onEngineReady?: (engine: AsciiEngineController | null) => void;
}

export function AsciiCanvas({
  initialMorph = 'shield',
  initialOpacity = 1,
  externalDriver = false,
  className = '',
  onEngineReady,
}: AsciiCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onEngineReadyRef = useRef(onEngineReady);
  const initMorphRef = useRef(initialMorph);
  const initOpacityRef = useRef(initialOpacity);
  const [backendLabel, setBackendLabel] = useState<string>('initializing');

  useEffect(() => {
    onEngineReadyRef.current = onEngineReady;
  }, [onEngineReady]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new AsciiEngine(canvas);
    engine.setMorph(initMorphRef.current, initMorphRef.current, 0);
    engine.setOpacity(initOpacityRef.current);
    setBackendLabel(engine.backend);
    onEngineReadyRef.current?.(engine);

    // Sync system prefers-reduced-motion preference cleanly
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    engine.setReducedMotion(mediaQuery.matches);
    const handleMotionChange = (event: MediaQueryListEvent) => {
      engine.setReducedMotion(event.matches);
    };
    mediaQuery.addEventListener('change', handleMotionChange);

    // ResizeObserver for crisp DPR-aligned cell metrics on viewport changes
    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const { width, height } = entry.contentRect;
      engine.resize(width, height, window.devicePixelRatio || 1);
    });
    resizeObserver.observe(canvas);

    // Pointer listeners only on fine-pointer devices (zero touch overhead)
    const finePointer = window.matchMedia('(pointer: fine)').matches;
    const handlePointerMove = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const xNorm = (event.clientX - rect.left) / rect.width;
      const yNorm = (event.clientY - rect.top) / rect.height;
      engine.setPointer(xNorm, yNorm, true);
    };
    const handlePointerLeave = () => {
      engine.setPointer(0.5, 0.5, false);
    };

    if (finePointer) {
      window.addEventListener('pointermove', handlePointerMove, { passive: true });
      document.addEventListener('pointerleave', handlePointerLeave);
    }

    // Standalone RAF loop only when no external gsap.ticker drives the engine
    let rafId: number | null = null;
    if (!externalDriver) {
      const tick = (nowMs: number) => {
        engine.step(nowMs);
        rafId = window.requestAnimationFrame(tick);
      };
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      mediaQuery.removeEventListener('change', handleMotionChange);
      resizeObserver.disconnect();
      if (finePointer) {
        window.removeEventListener('pointermove', handlePointerMove);
        document.removeEventListener('pointerleave', handlePointerLeave);
      }
      onEngineReadyRef.current?.(null);
      engine.dispose();
    };
  }, [externalDriver]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-ascii-backend={backendLabel}
      className={`pointer-events-none fixed inset-0 z-0 h-full w-full select-none ${className}`}
    />
  );
}
