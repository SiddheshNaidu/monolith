'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { ASCII_MORPH_LABELS } from '@/lib/ascii/constants';
import type { AsciiEngineController } from '@/lib/ascii/engine';
import {
  ASCII_MORPH_IDS,
  type AsciiDebugSnapshot,
  type AsciiIntroState,
  type AsciiMorphId,
  type AsciiQualityOverride,
} from '@/types/ascii';

interface AsciiDebugOverlayProps {
  readonly engine: AsciiEngineController | null;
}

const TIER_OPTIONS: readonly AsciiQualityOverride[] = [
  'auto',
  'high',
  'balanced',
  'lite',
];

const INACTIVE_INTRO: AsciiIntroState = {
  active: false,
  wormCrawl: 0,
  letterReveal: 1,
  letterBurp: 0,
  crimsonSweep: 0,
  blackHole: 0,
  bhRise: 0,
  whiteHoleBurst: 0,
  magnetPull: 0,
};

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
  const [tierOverride, setTierOverride] = useState<AsciiQualityOverride>('auto');
  const [reducedMotionOverride, setReducedMotionOverride] = useState<
    boolean | null
  >(null);
  const [paused, setPaused] = useState(false);

  const reducedMotion = reducedMotionOverride ?? systemReducedMotion;

  useEffect(() => {
    if (!enabled || !engine) return;
    const id = window.setInterval(() => {
      setSnapshot(engine.getDebugSnapshot());
    }, 150);
    return () => window.clearInterval(id);
  }, [enabled, engine]);

  if (!enabled) return null;

  const selectDirectMorph = (id: AsciiMorphId) => {
    setMorphFrom(id);
    setMorphTo(id);
    setProgress(0);
    engine?.setIntroState(INACTIVE_INTRO);
    engine?.setMorph(id, id, 0);
  };

  const handleScrub = (nextProgress: number) => {
    setProgress(nextProgress);
    engine?.setIntroState(INACTIVE_INTRO);
    engine?.setMorph(morphFrom, morphTo, nextProgress);
  };

  const handleOpacity = (nextOpacity: number) => {
    setOpacity(nextOpacity);
    engine?.setOpacity(nextOpacity);
  };

  const handleTierOverride = (next: AsciiQualityOverride) => {
    setTierOverride(next);
    engine?.setQualityOverride(next);
    if (engine) {
      setSnapshot(engine.getDebugSnapshot());
    }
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
      className="pointer-events-auto fixed right-4 bottom-4 z-50 w-[336px] select-none border border-hairline bg-surface p-4 font-mono text-[11px] text-ink"
    >
      <div className="flex items-center justify-between border-b border-hairline pb-2">
        <span className="tracking-[0.08em] text-crimson uppercase">
          DEBUG {'//'} ASCII ENGINE
        </span>
        <span className="text-muted">
          {snapshot ? `${snapshot.backend.toUpperCase()} / ${snapshot.tier.toUpperCase()}` : 'INIT'}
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
          <dt className="text-muted">FBO</dt>
          <dd className="tabular-nums text-ink">
            {snapshot ? `${snapshot.cols}×${snapshot.rows}` : '—'}
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted">DPR</dt>
          <dd className="tabular-nums text-ink">
            {snapshot?.dpr.toFixed(2) ?? '—'}
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted">COMPILE</dt>
          <dd className="tabular-nums text-ink">
            {snapshot ? `${snapshot.compileTimeMs.toFixed(1)}ms` : '—'}
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted">STEPS</dt>
          <dd className="tabular-nums text-ink">
            {snapshot?.raySteps ?? '—'}
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted">PARALLEL</dt>
          <dd className={snapshot?.parallelCompile ? 'text-ink' : 'text-muted'}>
            {snapshot?.parallelCompile ? 'KHR: ON' : 'FALLBACK'}
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted">READY</dt>
          <dd className="tabular-nums text-ink">
            {snapshot
              ? `${snapshot.programs.filter((p) => p.status === 'ready').length}/${snapshot.programs.length}`
              : '—'}
          </dd>
        </div>
        <div className="col-span-2 flex justify-between gap-2 border-t border-hairline/70 pt-1.5 text-[10px]">
          <dt className="shrink-0 text-muted">GPU</dt>
          <dd
            data-debug-gpu="true"
            className="truncate text-right text-ink/90"
            title={snapshot?.gpuRenderer ?? ''}
          >
            {snapshot?.gpuRenderer ?? '—'}
          </dd>
        </div>
      </dl>

      {snapshot && snapshot.programs.length > 0 && (
        <div className="mt-2.5 border-t border-hairline pt-2">
          <p className="mb-1 text-[10px] tracking-[0.08em] text-muted uppercase">
            SHADER POOL
          </p>
          <div className="grid grid-cols-3 gap-1 text-[9px]">
            {snapshot.programs.map((p) => (
              <div
                key={p.key}
                className={`flex items-center justify-between border px-1 py-0.5 ${
                  p.status === 'ready'
                    ? 'border-hairline text-ink'
                    : p.status === 'error'
                      ? 'border-crimson text-crimson'
                      : 'border-hairline/50 text-muted'
                }`}
              >
                <span className="truncate">{p.key.replace('packet-flow', 'pkt').replace('lab-grid', 'lab').replace('saarthirx', 'srx').replace('wordmark', 'wm')}</span>
                <span className="ml-1 tabular-nums text-[9px]">
                  {p.status === 'ready'
                    ? `${Math.round(p.compileMs)}ms`
                    : p.status === 'compiling'
                      ? '…'
                      : p.status === 'error'
                        ? '!'
                        : '·'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mt-3 border-t border-hairline pt-2.5">
        <p className="mb-1.5 text-[10px] tracking-[0.08em] text-muted uppercase">
          QUALITY TIER
        </p>
        <div className="grid grid-cols-4 gap-1">
          {TIER_OPTIONS.map((opt) => {
            const active = tierOverride === opt;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => handleTierOverride(opt)}
                className={`border px-1.5 py-1 text-[10px] uppercase transition-colors ${
                  active
                    ? 'border-crimson text-crimson'
                    : 'border-hairline text-muted hover:border-ink hover:text-ink'
                }`}
              >
                {opt}
              </button>
            );
          })}
        </div>
      </div>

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
                engine?.setIntroState(INACTIVE_INTRO);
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
                engine?.setIntroState(INACTIVE_INTRO);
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
