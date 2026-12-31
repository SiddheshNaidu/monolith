'use client';

import Image from 'next/image';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAudio } from '@/components/audio/AudioProvider';
import {
  buildSchematicCanvasTexture,
  ProjectSchematicPreview,
} from '@/components/shared/ProjectSchematicPreview';
import {
  renderAsciiGridFrame,
  sampleSourceToAsciiGrid,
  type AsciiFramePointer,
  type AsciiGridSnapshot,
} from '@/components/work/ascii-frame-renderer';
import type { AsciiMorphId } from '@/types/ascii';

export type PreviewRenderMode = 'ui' | 'ascii';

export interface WorkPreviewToggleProps {
  readonly slug: string;
  readonly index: string;
  readonly title: string;
  readonly morphId: AsciiMorphId;
  readonly placeholderVisual: boolean;
  readonly screenshot?: string | undefined;
  readonly screenshotAlt?: string | undefined;
}

const REVEAL_DURATION_MS = 420;
const POINTER_DECAY_PER_MS = 0.0022;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load preview image: ${src}`));
    img.src = src;
  });
}

/**
 * Case-study interactive viewport switcher: toggles in place between crisp
 * UI schematic / screenshot and a real-time 10-step ASCII luminance shader pass
 * (4x4 Bayer dithering + budgeted crimson edges + pointer wake) strictly inside
 * the 16:9 frame so the reading area stays undisturbed.
 */
export function WorkPreviewToggle({
  slug,
  index,
  title,
  morphId,
  placeholderVisual,
  screenshot,
  screenshotAlt,
}: WorkPreviewToggleProps) {
  const { playToggleClick } = useAudio();
  const [mode, setMode] = useState<PreviewRenderMode>('ui');
  const [asciiReady, setAsciiReady] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const stageRectRef = useRef<DOMRect | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sourceRef = useRef<HTMLCanvasElement | HTMLImageElement | null>(null);
  const gridRef = useRef<AsciiGridSnapshot | null>(null);
  const sizeRef = useRef<{ w: number; h: number; dpr: number }>({ w: 0, h: 0, dpr: 1 });
  const rafRef = useRef<number | null>(null);
  const revealStartRef = useRef<number>(0);
  const lastFrameRef = useRef<number>(0);
  const pointerRef = useRef<AsciiFramePointer>({ x: 0, y: 0, energy: 0 });
  const reducedMotionRef = useRef<boolean>(false);
  const fontFamilyRef = useRef<string>(
    '"IBM Plex Mono", ui-monospace, SFMono-Regular, monospace',
  );

  const hasLiveScreenshot = !placeholderVisual && Boolean(screenshot);

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const drawFrame = useCallback((nowMs: number, forceStatic = false) => {
    const step = (frameMs: number, isStatic: boolean) => {
      const canvas = canvasRef.current;
      const grid = gridRef.current;
      if (!canvas || !grid) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const { w, h, dpr } = sizeRef.current;
      if (w <= 0 || h <= 0) return;

      const dt = lastFrameRef.current > 0 ? Math.min(64, frameMs - lastFrameRef.current) : 16;
      lastFrameRef.current = frameMs;

      const reduced = reducedMotionRef.current || isStatic;
      const revealProgress = reduced
        ? 1
        : Math.min(1, Math.max(0, (frameMs - revealStartRef.current) / REVEAL_DURATION_MS));

      if (!reduced && pointerRef.current.energy > 0) {
        pointerRef.current = {
          ...pointerRef.current,
          energy: Math.max(0, pointerRef.current.energy - dt * POINTER_DECAY_PER_MS),
        };
      } else if (reduced) {
        pointerRef.current = { ...pointerRef.current, energy: 0 };
      }

      renderAsciiGridFrame(
        ctx,
        grid,
        w,
        h,
        dpr,
        revealProgress,
        pointerRef.current,
        fontFamilyRef.current,
      );

      const needsMoreFrames =
        !reduced &&
        !document.hidden &&
        (revealProgress < 1 || pointerRef.current.energy > 0.02);

      if (needsMoreFrames) {
        rafRef.current = window.requestAnimationFrame((nextMs) => {
          step(nextMs, false);
        });
      } else {
        rafRef.current = null;
      }
    };

    step(nowMs, forceStatic);
  }, []);

  const startLoop = useCallback(
    (resetReveal: boolean) => {
      stopLoop();
      if (resetReveal) {
        revealStartRef.current = performance.now();
      }
      lastFrameRef.current = 0;
      rafRef.current = window.requestAnimationFrame((nowMs) => {
        drawFrame(nowMs, false);
      });
    },
    [drawFrame, stopLoop],
  );

  // Sync canvas dimensions & luminance grid whenever ASCII mode is active
  const rebuildGrid = useCallback(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    const source = sourceRef.current;
    if (!stage || !canvas || !source) return;

    const rect = stage.getBoundingClientRect();
    stageRectRef.current = rect;
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1), 2);

    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    sizeRef.current = { w, h, dpr };

    const isCompact = w < 520;
    gridRef.current = sampleSourceToAsciiGrid(source, w, h, {
      cellW: isCompact ? 6 : 7,
      cellH: isCompact ? 10 : 11,
      crimsonEdgeThreshold: 0.36,
      maxCrimsonRatio: 0.02,
    });
  }, []);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotionRef.current = media.matches;
    const onChange = (event: MediaQueryListEvent) => {
      reducedMotionRef.current = event.matches;
    };
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (mode !== 'ascii') {
      stopLoop();
      return;
    }

    const canvas = canvasRef.current;
    if (canvas) {
      const computed = window.getComputedStyle(canvas).fontFamily;
      if (computed) {
        fontFamilyRef.current = computed;
      }
    }

    let cancelled = false;

    const init = async () => {
      if (!sourceRef.current) {
        if (hasLiveScreenshot && screenshot) {
          try {
            const loaded = await loadImage(screenshot);
            if (cancelled) return;
            sourceRef.current = loaded;
          } catch {
            if (cancelled) return;
            sourceRef.current = buildSchematicCanvasTexture(slug);
          }
        } else {
          sourceRef.current = buildSchematicCanvasTexture(slug);
        }
      }

      if (cancelled) return;
      rebuildGrid();
      setAsciiReady(true);
      startLoop(true);
    };

    void init();

    const stage = stageRef.current;
    const observer =
      stage && typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            if (!sourceRef.current) return;
            rebuildGrid();
            drawFrame(performance.now(), true);
          })
        : null;

    if (stage && observer) {
      observer.observe(stage);
    }

    const onVisibility = () => {
      if (document.hidden) {
        stopLoop();
      } else if (mode === 'ascii' && gridRef.current) {
        drawFrame(performance.now(), true);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      observer?.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      stopLoop();
    };
  }, [drawFrame, hasLiveScreenshot, mode, rebuildGrid, screenshot, slug, startLoop, stopLoop]);

  const handlePointerEnter = () => {
    const stage = stageRef.current;
    if (stage) {
      stageRectRef.current = stage.getBoundingClientRect();
    }
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (mode !== 'ascii' || reducedMotionRef.current) return;
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stageRectRef.current ?? stage.getBoundingClientRect();
    stageRectRef.current = rect;
    pointerRef.current = {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
      energy: 0.92,
    };
    if (rafRef.current === null) {
      startLoop(false);
    }
  };

  const handlePointerLeave = () => {
    if (mode !== 'ascii' || pointerRef.current.energy <= 0.02) return;
    if (rafRef.current === null) {
      startLoop(false);
    }
  };

  const handleModeChange = (nextMode: PreviewRenderMode) => {
    if (nextMode === mode) return;
    playToggleClick();
    if (nextMode === 'ui') {
      stopLoop();
      setAsciiReady(false);
    }
    setMode(nextMode);
  };

  return (
    <figure className="w-full">
      {/* Hairline viewport chrome bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border border-b-0 border-hairline bg-surface px-4 py-2.5">
        <div className="type-micro flex items-center gap-2.5 text-muted">
          <span
            aria-hidden="true"
            className={`inline-block h-1.5 w-1.5 transition-colors ${
              mode === 'ascii' ? 'bg-crimson' : 'bg-ink'
            }`}
          />
          <span>
            FIG {index} {'//'}{' '}
            {mode === 'ascii'
              ? 'ASCII LUMINANCE PASS'
              : hasLiveScreenshot
                ? 'INTERFACE CAPTURE'
                : 'ARCHITECTURAL SCHEMATIC'}
          </span>
        </div>

        <div
          role="group"
          aria-label="Preview render mode"
          className="inline-flex border border-hairline bg-canvas"
        >
          <button
            type="button"
            data-cursor="TOGGLE"
            aria-pressed={mode === 'ui'}
            onClick={() => handleModeChange('ui')}
            className={`type-micro px-3.5 py-1.5 transition-colors ${
              mode === 'ui'
                ? 'bg-ink text-canvas'
                : 'text-muted hover:text-ink'
            }`}
          >
            UI
          </button>
          <button
            type="button"
            data-cursor="TOGGLE"
            aria-pressed={mode === 'ascii'}
            onClick={() => handleModeChange('ascii')}
            className={`type-micro border-l border-hairline px-3.5 py-1.5 transition-colors ${
              mode === 'ascii'
                ? 'bg-crimson text-white'
                : 'text-muted hover:text-ink'
            }`}
          >
            ASCII
          </button>
        </div>
      </div>

      {/* Locked 16:9 viewport container — zero CLS on mode switch */}
      <div
        ref={stageRef}
        onPointerEnter={handlePointerEnter}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        className="relative aspect-[16/9] w-full overflow-hidden border border-hairline bg-canvas"
      >
        {/* UI layer */}
        <div
          aria-hidden={mode !== 'ui'}
          className={`absolute inset-0 transition-opacity duration-200 ${
            mode === 'ui'
              ? 'opacity-100'
              : 'pointer-events-none opacity-0'
          }`}
        >
          {hasLiveScreenshot && screenshot ? (
            <Image
              src={screenshot}
              alt={screenshotAlt ?? `${title} interface preview`}
              fill
              priority
              sizes="(max-width: 1024px) 100vw, 1280px"
              className="object-cover"
            />
          ) : (
            <ProjectSchematicPreview
              slug={slug}
              title={title}
              morphId={morphId}
              className="h-full border-0"
            />
          )}
        </div>

        {/* Local real-time ASCII luminance canvas layer */}
        <canvas
          ref={canvasRef}
          role="img"
          aria-hidden={mode !== 'ascii'}
          aria-label={`${title} rendered as a 10-step ASCII luminance field`}
          className={`absolute inset-0 block h-full w-full font-mono transition-opacity duration-200 ${
            mode === 'ascii' && asciiReady
              ? 'opacity-100'
              : 'pointer-events-none opacity-0'
          }`}
        />
      </div>

      <figcaption className="mt-2.5 flex flex-wrap items-center justify-between gap-2 font-mono text-xs uppercase tracking-[0.06em] text-muted">
        <span>
          {mode === 'ascii'
            ? '10-STEP RAMP // 4×4 BAYER DITHER // SWEEP POINTER OVER FRAME'
            : hasLiveScreenshot
              ? `${title} — CAPTURED INTERFACE`
              : `${title} — ARCHITECTURAL SCHEMATIC // SYSTEM DIAGRAM`}
        </span>
        <span className="tabular-nums">16:9</span>
      </figcaption>
    </figure>
  );
}
