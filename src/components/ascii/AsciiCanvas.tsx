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

    let cancelled = false;
    let initRaf = 0;
    let initTimer = 0;
    let cleanupFns: Array<() => void> = [];
    let engineInstance: AsciiEngine | null = null;

    const bootEngine = () => {
      if (cancelled || !canvas.isConnected) return;

      const engine = new AsciiEngine(canvas);
      engineInstance = engine;
      engine.setMorph(initMorphRef.current, initMorphRef.current, 0);
      engine.setOpacity(initOpacityRef.current);
      setBackendLabel(engine.backend);
      onEngineReadyRef.current?.(engine);

      const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      let isReduced = mediaQuery.matches;
      engine.setReducedMotion(isReduced);

      // Cache fixed-canvas dimensions so pointermove never forces layout via getBoundingClientRect()
      let cachedW = Math.max(1, window.innerWidth);
      let cachedH = Math.max(1, window.innerHeight);

      const resizeObserver = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry) return;
        const { width, height } = entry.contentRect;
        cachedW = Math.max(1, width);
        cachedH = Math.max(1, height);
        engine.resize(cachedW, cachedH, window.devicePixelRatio || 1);
      });
      resizeObserver.observe(canvas);

      const finePointer = window.matchMedia('(pointer: fine)').matches;
      const handlePointerMove = (event: PointerEvent) => {
        if (isReduced || cachedW <= 0 || cachedH <= 0) return;
        const xNorm = event.clientX / cachedW;
        const yNorm = event.clientY / cachedH;
        engine.setPointer(xNorm, yNorm, true);
      };
      const handlePointerLeave = () => {
        engine.setPointer(0.5, 0.5, false);
      };

      const handleMotionChange = (event: MediaQueryListEvent) => {
        isReduced = event.matches;
        engine.setReducedMotion(event.matches);
      };
      mediaQuery.addEventListener('change', handleMotionChange);

      if (finePointer) {
        window.addEventListener('pointermove', handlePointerMove, { passive: true });
        document.addEventListener('pointerleave', handlePointerLeave);
      }

      let rafId: number | null = null;
      const startLoop = () => {
        if (externalDriver || rafId !== null || document.hidden || isReduced) return;
        const tick = (nowMs: number) => {
          if (document.hidden || isReduced) {
            rafId = null;
            return;
          }
          engine.step(nowMs);
          rafId = window.requestAnimationFrame(tick);
        };
        rafId = window.requestAnimationFrame(tick);
      };
      const stopLoop = () => {
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
      };

      const handleVisibilityChange = () => {
        if (document.hidden) {
          stopLoop();
        } else {
          engine.resume();
          startLoop();
        }
      };
      if (!externalDriver) {
        document.addEventListener('visibilitychange', handleVisibilityChange);
        startLoop();
      }

      cleanupFns = [
        stopLoop,
        () => {
          if (!externalDriver) {
            document.removeEventListener('visibilitychange', handleVisibilityChange);
          }
        },
        () => mediaQuery.removeEventListener('change', handleMotionChange),
        () => resizeObserver.disconnect(),
        () => {
          if (finePointer) {
            window.removeEventListener('pointermove', handlePointerMove);
            document.removeEventListener('pointerleave', handlePointerLeave);
          }
        },
      ];
    };

    // Yield 1 painted frame + macrotask so #boot-shell CSS compositor animation is running
    // smoothly before synchronous WebGL2 shader compile & atlas generation touch the GPU.
    initRaf = window.requestAnimationFrame(() => {
      if (cancelled) return;
      initTimer = window.setTimeout(bootEngine, 0);
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(initRaf);
      window.clearTimeout(initTimer);
      cleanupFns.forEach((fn) => fn());
      if (engineInstance) {
        onEngineReadyRef.current?.(null);
        engineInstance.dispose();
        engineInstance = null;
      }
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
