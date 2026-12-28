'use client';

import { usePathname } from 'next/navigation';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type JSX,
  type ReactNode,
} from 'react';
import { SoundEntrySlate } from '@/components/audio/SoundEntrySlate';
import { createSoundEngine } from '@/lib/audio/sound-engine';
import type { IntroAudioCue, SoundEngineController } from '@/lib/audio/types';

export type { IntroAudioCue };

export interface AudioContextValue {
  readonly enabled: boolean;
  readonly entryResolved: boolean;
  readonly toggle: () => void;
  readonly enterWithSound: () => void;
  readonly enterSilent: () => void;
  readonly playToggleClick: () => void;
  readonly playCopyConfirm: () => void;
  readonly playHoverTick: () => void;
  readonly playIntroCue: (cue: IntroAudioCue) => void;
  readonly updateBlackHoleTension: (
    blackHole: number,
    bhRise: number,
    whiteHoleBurst: number,
  ) => void;
  readonly silenceIntroTension: () => void;
  readonly updateMorphSweep: (progress: number, velocity: number) => void;
  readonly playMorphLock: (morphId: string) => void;
  readonly silenceMorphSweep: () => void;
}

const HOVER_TARGET_SELECTOR = [
  'header nav a',
  'article[data-work-index]',
  'button[data-cursor="TOGGLE"]',
  'button[data-cursor="COPY"]',
  'a[data-cursor="INSPECT"]',
  'a[data-cursor="OPEN"]',
  'button[data-cursor="OPEN"]',
  'button[data-cursor="SELECT"]',
  '[data-sound-hover]',
].join(', ');

const AudioContext = createContext<AudioContextValue | null>(null);

export function useAudio(): AudioContextValue {
  const ctx = useContext(AudioContext);
  if (!ctx) {
    throw new Error('useAudio must be used within <AudioProvider>');
  }
  return ctx;
}

function isLabReadingRoute(pathname: string): boolean {
  return pathname.startsWith('/lab/') && pathname.length > 5;
}

export function AudioProvider({
  children,
}: {
  readonly children: ReactNode;
}): JSX.Element {
  const pathname = usePathname();
  const isLabArticle = isLabReadingRoute(pathname);

  // Default muted across all sessions including prefers-reduced-motion: reduce.
  // Never auto-enables without an explicit user gesture.
  const [enabled, setEnabled] = useState(false);

  // Gate ONLY fresh landings on `/`. Sub-routes resolve immediately so deep
  // links to case studies or lab articles are never blocked by the entry slate.
  const [entryResolved, setEntryResolved] = useState<boolean>(
    () => pathname !== '/',
  );

  const engineRef = useRef<SoundEngineController | null>(null);
  const enabledRef = useRef(false);
  const isLabArticleRef = useRef(isLabArticle);
  const lastHoveredRef = useRef<Element | null>(null);
  const lastScrollYRef = useRef<number>(0);
  const lastScrollTimeRef = useRef<number>(0);

  const getEngine = useCallback((): SoundEngineController => {
    if (!engineRef.current) {
      engineRef.current = createSoundEngine();
    }
    return engineRef.current;
  }, []);

  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  useEffect(() => {
    isLabArticleRef.current = isLabArticle;
    const engine = engineRef.current;
    if (!engine) return;
    const shouldSuspend =
      !enabledRef.current || isLabArticle || document.hidden;
    engine.setSuspended(shouldSuspend);
  }, [isLabArticle]);

  // Document visibility lifecycle + full teardown on unmount
  useEffect(() => {
    lastScrollYRef.current = window.scrollY;
    lastScrollTimeRef.current = performance.now();

    const onVisibilityChange = () => {
      const engine = engineRef.current;
      if (!engine) return;
      const shouldSuspend =
        !enabledRef.current || isLabArticleRef.current || document.hidden;
      engine.setSuspended(shouldSuspend);
    };

    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, []);

  // Selective delegated hover ticks + velocity-capped passive scroll breaths
  useEffect(() => {
    const onPointerOver = (event: PointerEvent) => {
      if (!enabledRef.current || isLabArticleRef.current || document.hidden) {
        return;
      }
      if (event.pointerType === 'touch') return;

      const target = event.target;
      if (!(target instanceof Element)) {
        lastHoveredRef.current = null;
        return;
      }

      const matched = target.closest(HOVER_TARGET_SELECTOR);
      if (!matched) {
        lastHoveredRef.current = null;
        return;
      }

      // Ignore transitions between child spans inside the same interactive control
      if (matched === lastHoveredRef.current) return;
      lastHoveredRef.current = matched;
      engineRef.current?.playHoverTick();
    };

    const onPointerLeaveRoot = () => {
      lastHoveredRef.current = null;
    };

    const onScroll = () => {
      if (!enabledRef.current || isLabArticleRef.current || document.hidden) {
        lastScrollYRef.current = window.scrollY;
        lastScrollTimeRef.current = performance.now();
        return;
      }

      const nowMs = performance.now();
      const nextY = window.scrollY;
      const dtSec = (nowMs - lastScrollTimeRef.current) / 1000;
      const dy = nextY - lastScrollYRef.current;

      lastScrollYRef.current = nextY;
      lastScrollTimeRef.current = nowMs;

      if (dtSec <= 0 || Math.abs(dy) < 2) return;
      const velocity = dy / Math.max(dtSec, 0.008);
      engineRef.current?.playScrollBreath(velocity);
    };

    document.addEventListener('pointerover', onPointerOver, {
      capture: true,
      passive: true,
    });
    document.documentElement.addEventListener(
      'pointerleave',
      onPointerLeaveRoot,
      { passive: true },
    );
    window.addEventListener('scroll', onScroll, { passive: true });

    return () => {
      document.removeEventListener('pointerover', onPointerOver, {
        capture: true,
      });
      document.documentElement.removeEventListener(
        'pointerleave',
        onPointerLeaveRoot,
      );
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  const enterWithSound = useCallback(() => {
    const engine = getEngine();
    const shouldSuspend = isLabArticleRef.current || document.hidden;
    engine.unlock();
    engine.setSuspended(shouldSuspend);
    engine.setEnabled(true);
    enabledRef.current = true;
    setEnabled(true);
    setEntryResolved(true);
    if (!shouldSuspend) {
      engine.playToggleClick();
    }
  }, [getEngine]);

  const enterSilent = useCallback(() => {
    if (engineRef.current) {
      engineRef.current.silenceIntroTension();
      engineRef.current.setEnabled(false);
    }
    enabledRef.current = false;
    setEnabled(false);
    setEntryResolved(true);
  }, []);

  const toggle = useCallback(() => {
    const next = !enabledRef.current;
    if (next) {
      const engine = getEngine();
      const shouldSuspend = isLabArticleRef.current || document.hidden;
      engine.unlock();
      engine.setSuspended(shouldSuspend);
      engine.setEnabled(true);
      enabledRef.current = true;
      setEnabled(true);
      if (!shouldSuspend) {
        engine.playToggleClick();
      }
      return;
    }

    engineRef.current?.silenceIntroTension();
    engineRef.current?.setEnabled(false);
    enabledRef.current = false;
    setEnabled(false);
  }, [getEngine]);

  const playToggleClick = useCallback(() => {
    if (!enabledRef.current || isLabArticleRef.current) return;
    engineRef.current?.playToggleClick();
  }, []);

  const playCopyConfirm = useCallback(() => {
    if (!enabledRef.current || isLabArticleRef.current) return;
    engineRef.current?.playCopyConfirm();
  }, []);

  const playHoverTick = useCallback(() => {
    if (!enabledRef.current || isLabArticleRef.current) return;
    engineRef.current?.playHoverTick();
  }, []);

  const playIntroCue = useCallback((cue: IntroAudioCue) => {
    if (!enabledRef.current || isLabArticleRef.current) return;
    engineRef.current?.playIntroCue(cue);
  }, []);

  const updateBlackHoleTension = useCallback(
    (blackHole: number, bhRise: number, whiteHoleBurst: number) => {
      if (!enabledRef.current || isLabArticleRef.current) return;
      engineRef.current?.updateBlackHoleTension(
        blackHole,
        bhRise,
        whiteHoleBurst,
      );
    },
    [],
  );

  const silenceIntroTension = useCallback(() => {
    engineRef.current?.silenceIntroTension();
  }, []);

  const updateMorphSweep = useCallback((progress: number, velocity: number) => {
    if (!enabledRef.current || isLabArticleRef.current) return;
    engineRef.current?.updateMorphSweep(progress, velocity);
  }, []);

  const playMorphLock = useCallback((morphId: string) => {
    if (!enabledRef.current || isLabArticleRef.current) return;
    engineRef.current?.playMorphLock(morphId);
  }, []);

  const silenceMorphSweep = useCallback(() => {
    engineRef.current?.silenceMorphSweep();
  }, []);

  const value = useMemo<AudioContextValue>(
    () => ({
      enabled,
      entryResolved,
      toggle,
      enterWithSound,
      enterSilent,
      playToggleClick,
      playCopyConfirm,
      playHoverTick,
      playIntroCue,
      updateBlackHoleTension,
      silenceIntroTension,
      updateMorphSweep,
      playMorphLock,
      silenceMorphSweep,
    }),
    [
      enabled,
      entryResolved,
      toggle,
      enterWithSound,
      enterSilent,
      playToggleClick,
      playCopyConfirm,
      playHoverTick,
      playIntroCue,
      updateBlackHoleTension,
      silenceIntroTension,
      updateMorphSweep,
      playMorphLock,
      silenceMorphSweep,
    ],
  );

  return (
    <AudioContext.Provider value={value}>
      {children}
      <SoundEntrySlate />
    </AudioContext.Provider>
  );
}
