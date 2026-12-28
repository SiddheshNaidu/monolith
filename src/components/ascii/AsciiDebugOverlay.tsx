'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { ASCII_MORPH_LABELS } from '@/lib/ascii/constants';
import type { AsciiEngineController } from '@/lib/ascii/engine';
import {
  ASCII_MORPH_IDS,
  type AsciiDebugSnapshot,
  type AsciiMorphId,
} from '@/types/ascii';

interface AsciiDebugOverlayProps {
  readonly engine: AsciiEngineController | null;
}

const noopSubscribe = () => () => {};

function getDebugEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('debug') === 'ascii';
}

function getSystemReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function AsciiDebugOverlayInner({ engine }: AsciiDebugOverlayProps) {
  const enabled = useSyncExternalStore(
    noopSubscribe,
    getDebugEnabled,
    () => false,
  );
  const systemReducedMotion = useSyncExternalStore(
    noopSubscribe,
    getSystemReducedMotion,
    () => false,
  );

  const [snapshot, setSnapshot] = useState<AsciiDebugSnapshot | null>(null);
  const [morphFrom, setMorphFrom] = useState<AsciiMorphId>('shield');
  const [morphTo, setMorphTo] = useState<AsciiMorphId>('wave');
  const [progress, setProgress] = useState(0);
  const [opacity, setOpacity] = useState(1);
  const [reducedMotionOverride, setReducedMotionOverride] = useState<
    boolean | null
  >(null);
  const [paused, setPaused] = useState(false);

  const reducedMotion = reducedMotionOverride ?? systemReducedMotion;

  useEffect(() => {
    if (!enabled || !engine) return;
    const id = window.setInterval(() => {
      setSnapshot(engine.getDebugSnapshot());
    }, 120);
    return () => window.clearInterval(id);
  }, [enabled, engine]);

  if (!enabled) return null;

  const selectDirectMorph = (id: AsciiMorphId) => {
    setMorphFrom(id);
    setMorphTo(id);
    setProgress(0);
    engine?.setMorph(id, id, 0);
  };

  const handleScrub = (nextProgress: number) => {
    setProgress(nextProgress);
    engine?.setMorph(morphFrom, morphTo, nextProgress);
  };

  const handleOpacity = (nextOpacity: number) => {
    setOpacity(nextOpacity);
    engine?.setOpacity(nextOpacity);
  };

  const handleReducedMotion = () => {
    const next = !reducedMotion;
    setReducedMotionOverride(next);
    engine?.setReducedMotion(next);
  };

  const handlePauseToggle = () => {
    const next = !paused;
    setPaused(next);
    if (next) {
      engine?.pause();
    } else {
      engine?.resume();
    }
  };

  return (
    <aside
      aria-label="ASCII engine debug overlay"
      className="pointer-events-auto fixed right-4 bottom-4 z-50 w-[320px] select-none border border-hairline bg-surface p-4 font-mono text-[11px] text-ink"
    >
      <div className="flex items-center justify-between border-b border-hairline pb-2">
        <span className="tracking-[0.08em] text-crimson uppercase">
          DEBUG {'//'} ASCII ENGINE
        </span>
        <span className="text-muted">
          {snapshot?.backend.toUpperCase() ?? 'INIT'}
        </span>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
        <div className="flex justify-between">
          <dt className="text-muted">FPS</dt>
          <dd className="tabular-nums text-ink">{snapshot?.fps ?? 0}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted">FRAME</dt>
          <dd className="tabular-nums text-ink">
            {snapshot?.frameTimeMs.toFixed(2) ?? '0.00'}ms
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted">GRID</dt>
          <dd className="tabular-nums text-ink">
            {snapshot ? `${snapshot.cols}×${snapshot.rows}` : '—'}
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted">DPR</dt>
          <dd className="tabular-nums text-ink">
            {snapshot?.dpr.toFixed(1) ?? '—'}
          </dd>
        </div>
      </dl>

      <div className="mt-3 border-t border-hairline pt-3">
        <p className="mb-2 text-[10px] tracking-[0.08em] text-muted uppercase">
          MORPH TARGETS
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          {ASCII_MORPH_IDS.map((id) => {
            const active = morphFrom === id && progress === 0;
            return (
              <button
                key={id}
                type="button"
                onClick={() => selectDirectMorph(id)}
                className={`border px-2 py-1 text-left transition-colors ${
                  active
                    ? 'border-crimson text-crimson'
                    : 'border-hairline text-muted hover:border-ink hover:text-ink'
                }`}
              >
                {ASCII_MORPH_LABELS[id]}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-3 border-t border-hairline pt-3 space-y-2">
        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="text-[10px] text-muted uppercase">FROM</span>
            <select
              value={morphFrom}
              onChange={(e) => {
                const next = e.target.value as AsciiMorphId;
                setMorphFrom(next);
                engine?.setMorph(next, morphTo, progress);
              }}
              className="mt-1 w-full border border-hairline bg-canvas px-1.5 py-1 text-ink"
            >
              {ASCII_MORPH_IDS.map((id) => (
                <option key={id} value={id}>
                  {id}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-[10px] text-muted uppercase">TO</span>
            <select
              value={morphTo}
              onChange={(e) => {
                const next = e.target.value as AsciiMorphId;
                setMorphTo(next);
                engine?.setMorph(morphFrom, next, progress);
              }}
              className="mt-1 w-full border border-hairline bg-canvas px-1.5 py-1 text-ink"
            >
              {ASCII_MORPH_IDS.map((id) => (
                <option key={id} value={id}>
                  {id}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="block">
          <div className="flex justify-between text-[10px] text-muted uppercase">
            <span>MORPH PROGRESS</span>
            <span className="tabular-nums text-ink">{progress.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={progress}
            onChange={(e) => handleScrub(Number(e.target.value))}
            className="mt-1 w-full accent-crimson"
          />
        </label>

        <label className="block">
          <div className="flex justify-between text-[10px] text-muted uppercase">
            <span>OPACITY</span>
            <span className="tabular-nums text-ink">{opacity.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={opacity}
            onChange={(e) => handleOpacity(Number(e.target.value))}
            className="mt-1 w-full accent-crimson"
          />
        </label>
      </div>

      <div className="mt-3 flex gap-2 border-t border-hairline pt-3">
        <button
          type="button"
          onClick={handleReducedMotion}
          className={`flex-1 border px-2 py-1 uppercase ${
            reducedMotion
              ? 'border-crimson text-crimson'
              : 'border-hairline text-muted hover:text-ink'
          }`}
        >
          {reducedMotion ? 'REDUCED: ON' : 'REDUCED: OFF'}
        </button>
        <button
          type="button"
          onClick={handlePauseToggle}
          className={`flex-1 border px-2 py-1 uppercase ${
            paused
              ? 'border-crimson text-crimson'
              : 'border-hairline text-muted hover:text-ink'
          }`}
        >
          {paused ? 'RESUME' : 'PAUSE'}
        </button>
      </div>
    </aside>
  );
}

/**
 * Dead-code-eliminated in production builds.
 */
export function AsciiDebugOverlay({ engine }: AsciiDebugOverlayProps) {
  if (process.env.NODE_ENV === 'production') {
    return null;
  }
  return <AsciiDebugOverlayInner engine={engine} />;
}
