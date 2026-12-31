'use client';

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { usePathname } from 'next/navigation';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AsciiCanvas } from '@/components/ascii/AsciiCanvas';
import { AsciiDebugOverlay } from '@/components/ascii/AsciiDebugOverlay';
import { useAudio } from '@/components/audio/AudioProvider';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { Preloader } from '@/components/motion/Preloader';
import { PrecisionReticle } from '@/components/motion/PrecisionReticle';
import {
  PRELOADER_CONFIG,
  resolveRouteProfile,
} from '@/config/ascii-choreography';
import type { AsciiEngineController } from '@/lib/ascii/engine';
import { markIntroSeen, shouldBypassIntroForDevice } from '@/lib/ascii/quality';
import type { AsciiIntroState, AsciiMorphId } from '@/types/ascii';

gsap.registerPlugin(ScrollTrigger);

const HEADER_OFFSET = -56;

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

const PRIMED_INTRO: AsciiIntroState = {
  active: true,
  wormCrawl: 0,
  letterReveal: 0,
  letterBurp: 0,
  crimsonSweep: 0,
  blackHole: 0,
  bhRise: 0,
  whiteHoleBurst: 0,
  magnetPull: 0,
};

export interface MotionContextValue {
  readonly engine: AsciiEngineController | null;
  readonly preloaderDone: boolean;
  readonly reducedMotion: boolean;
  readonly scrollTo: (target: string | number, immediate?: boolean) => void;
  readonly setMorphImmediate: (
    from: AsciiMorphId,
    to: AsciiMorphId,
    progress: number,
  ) => void;
  readonly setCanvasOpacity: (opacity: number) => void;
}

const MotionContext = createContext<MotionContextValue | null>(null);

export function useMotion(): MotionContextValue {
  const ctx = useContext(MotionContext);
  if (!ctx) {
    throw new Error('useMotion must be used within <MotionProvider>');
  }
  return ctx;
}

export function MotionProvider({ children }: { readonly children: ReactNode }) {
  const pathname = usePathname();
  const { entryResolved, enterSilent } = useAudio();
  const [engine, setEngine] = useState<AsciiEngineController | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [preloaderDone, setPreloaderDone] = useState<boolean>(pathname !== '/');
  const [heroRevealed, setHeroRevealed] = useState<boolean>(pathname !== '/');
  const [instantReveal, setInstantReveal] = useState<boolean>(false);

  const engineRef = useRef<AsciiEngineController | null>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const prevPathnameRef = useRef<string | null>(null);
  const opacityProxyRef = useRef<{ value: number }>({
    value: pathname === '/' ? 1 : resolveRouteProfile(pathname).opacity,
  });

  useEffect(() => {
    engineRef.current = engine;
    if (engine && pathname === '/' && !preloaderDone && shouldBypassIntroForDevice(engine.gpuRenderer)) {
      markIntroSeen();
      engine.setIntroState(INACTIVE_INTRO);
      engine.setMorph(PRELOADER_CONFIG.targetMorph, PRELOADER_CONFIG.targetMorph, 0);
      engine.setOpacity(PRELOADER_CONFIG.targetOpacity);
      opacityProxyRef.current.value = PRELOADER_CONFIG.targetOpacity;
      const raf = window.requestAnimationFrame(() => {
        enterSilent();
        setInstantReveal(true);
        setHeroRevealed(true);
        setPreloaderDone(true);
      });
      return () => window.cancelAnimationFrame(raf);
    }
  }, [engine, enterSilent, pathname, preloaderDone]);

  // Prevent browser scroll restoration from jumping straight to mid-page/#work after reload
  // Drive SSR #boot-shell real-time eclipse progress & Totality exit as soon as
  // Pass 2 + ONLY the Priority 1 opening program are ready and have drawn Frame 1.
  useEffect(() => {
    const win = window as unknown as {
      __sidBypassEffects?: boolean;
      __sidBootSettled?: boolean;
    };

    let bootFinished = false;

    const finishBootShell = (immediate: boolean) => {
      if (bootFinished) return;
      bootFinished = true;
      const shell = document.getElementById('boot-shell');
      if (!shell || shell.getAttribute('data-boot-state') === 'done') {
        win.__sidBootSettled = true;
        window.dispatchEvent(new CustomEvent('sid:boot-settled'));
        engineRef.current?.startBackgroundCompiles();
        return;
      }

      shell.style.setProperty('--boot-progress', '1');

      if (immediate) {
        shell.setAttribute('data-boot-state', 'done');
        win.__sidBootSettled = true;
        window.dispatchEvent(new CustomEvent('sid:boot-settled'));
        engineRef.current?.startBackgroundCompiles();
        return;
      }

      if (shell.getAttribute('data-boot-state') !== 'exiting') {
        shell.setAttribute('data-boot-state', 'exiting');
      }

      window.setTimeout(() => {
        win.__sidBootSettled = true;
        window.dispatchEvent(new CustomEvent('sid:boot-settled'));
      }, 520);
      window.setTimeout(() => {
        shell.setAttribute('data-boot-state', 'done');
        engineRef.current?.startBackgroundCompiles();
      }, 920);
    };

    const handleBypass = () => {
      markIntroSeen();
      enterSilent();
      engineRef.current?.setQualityOverride('lite');
      engineRef.current?.setIntroState(INACTIVE_INTRO);
      engineRef.current?.setMorph(
        PRELOADER_CONFIG.targetMorph,
        PRELOADER_CONFIG.targetMorph,
        0,
      );
      engineRef.current?.setOpacity(PRELOADER_CONFIG.targetOpacity);
      setInstantReveal(true);
      setHeroRevealed(true);
      setPreloaderDone(true);
      finishBootShell(false);
    };

    if (win.__sidBypassEffects) {
      const raf = window.requestAnimationFrame(handleBypass);
      return () => window.cancelAnimationFrame(raf);
    }

    window.addEventListener('sid:bypass-effects', handleBypass);

    if (
      pathname !== '/' ||
      document.documentElement.getAttribute('data-boot-skip') === '1'
    ) {
      finishBootShell(true);
      return () => window.removeEventListener('sid:bypass-effects', handleBypass);
    }

    if (!engine) {
      return () => window.removeEventListener('sid:bypass-effects', handleBypass);
    }

    let cancelled = false;
    let rafId = 0;
    const MIN_ECLIPSE_MS = 1650;
    const bootStartMs = performance.now();
    let lastProgress = -1;

    const watchProgress = (nowMs: number) => {
      if (cancelled || bootFinished) return;
      const realProgress = engine.bootProgress;
      const timeProgress = Math.min(1, (nowMs - bootStartMs) / MIN_ECLIPSE_MS);
      // Pace the eclipse calmly even when local/cached packages finish early
      const visualProgress = Math.max(0.12, Math.min(realProgress, timeProgress));
      if (Math.abs(visualProgress - lastProgress) >= 0.01) {
        lastProgress = visualProgress;
        const shell = document.getElementById('boot-shell');
        if (shell) {
          shell.style.setProperty('--boot-progress', visualProgress.toFixed(2));
        }
      }
      if (engine.isFirstFrameReady && timeProgress >= 1) {
        rafId = window.requestAnimationFrame(() => {
          if (!cancelled) finishBootShell(false);
        });
        return;
      }
      rafId = window.requestAnimationFrame(watchProgress);
    };

    rafId = window.requestAnimationFrame(watchProgress);

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('sid:bypass-effects', handleBypass);
    };
  }, [engine, enterSilent, pathname]);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
  }, []);

  // Lock page scroll strictly during the pre-reveal intro acts on `/` so accidental input never jumps to #work
  useEffect(() => {
    if (pathname !== '/' || heroRevealed) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (lenisRef.current) {
      lenisRef.current.scrollTo(0, { immediate: true });
    } else {
      window.scrollTo(0, 0);
    }
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [heroRevealed, pathname]);

  // Unified Lenis + GSAP ticker + ASCII engine frame loop (lagSmoothing(0))
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncReducedRaf = window.requestAnimationFrame(() => {
      setReducedMotion(media.matches);
      if (media.matches || (window.location.pathname === '/' && shouldBypassIntroForDevice())) {
        markIntroSeen();
        enterSilent();
        setInstantReveal(true);
        setHeroRevealed(true);
        setPreloaderDone(true);
      }
    });

    const onMediaChange = (event: MediaQueryListEvent) => {
      setReducedMotion(event.matches);
      if (event.matches) {
        setHeroRevealed(true);
        setPreloaderDone(true);
      }
    };
    media.addEventListener('change', onMediaChange);

    let localLenis: Lenis | null = null;
    if (!media.matches) {
      localLenis = new Lenis({
        lerp: 0.09,
        smoothWheel: true,
        touchMultiplier: 1.5,
      });
      localLenis.on('scroll', ScrollTrigger.update);
      lenisRef.current = localLenis;
    }

    gsap.ticker.lagSmoothing(0);

    const onTick = (timeSec: number) => {
      if (document.hidden) return;
      if (localLenis) {
        localLenis.raf(timeSec * 1000);
      }
      engineRef.current?.step(performance.now());
    };

    gsap.ticker.add(onTick);

    return () => {
      window.cancelAnimationFrame(syncReducedRaf);
      gsap.ticker.remove(onTick);
      media.removeEventListener('change', onMediaChange);
      if (localLenis) {
        localLenis.off('scroll', ScrollTrigger.update);
        localLenis.destroy();
        lenisRef.current = null;
      }
    };
  }, [enterSilent]);

  // Route-change scroll reset ONLY on pathname transitions (never when loader/entry state changes!)
  useEffect(() => {
    const prevPathname = prevPathnameRef.current;
    prevPathnameRef.current = pathname;

    const hash = typeof window !== 'undefined' ? window.location.hash : '';
    const isCrossRouteHash =
      prevPathname !== null && prevPathname !== pathname && Boolean(hash);

    if (isCrossRouteHash) {
      // Honor explicit cross-route hash navigation like `/lab` -> `/#work`
      window.requestAnimationFrame(() => {
        if (lenisRef.current) {
          lenisRef.current.scrollTo(hash, { offset: HEADER_OFFSET, immediate: true });
        } else {
          document.querySelector(hash)?.scrollIntoView({ behavior: 'auto' });
        }
      });
      return;
    }

    // Fresh `/` load (even with stale `#work` hash in URL) always starts squarely on Hero (`y = 0`)
    if (pathname === '/' && prevPathname === null && hash) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }

    if (lenisRef.current) {
      lenisRef.current.scrollTo(0, { immediate: true });
    } else if (typeof window !== 'undefined') {
      window.scrollTo(0, 0);
    }
  }, [pathname]);

  // Route transition cleanup & ASCII canvas profile tweening (zero WebGL reload!)
  useEffect(() => {
    ScrollTrigger.getAll().forEach((trigger) => trigger.kill());

    const activeEngine = engineRef.current;
    if (!activeEngine) return;

    const profile = resolveRouteProfile(pathname);
    activeEngine.setImageSource(null, 0);

    if (pathname === '/' && !preloaderDone) {
      if (shouldBypassIntroForDevice(activeEngine.gpuRenderer)) {
        activeEngine.setMode('active');
        activeEngine.setIntroState(INACTIVE_INTRO);
        activeEngine.setMorph(PRELOADER_CONFIG.targetMorph, PRELOADER_CONFIG.targetMorph, 0);
        activeEngine.setOpacity(PRELOADER_CONFIG.targetOpacity);
        opacityProxyRef.current.value = PRELOADER_CONFIG.targetOpacity;
        return;
      }
      activeEngine.setMode('active');
      activeEngine.setMorph('wordmark', 'wordmark', 0);
      if (!entryResolved) {
        activeEngine.setIntroState(PRIMED_INTRO);
      }
      activeEngine.setOpacity(1);
      opacityProxyRef.current.value = 1;
      return;
    }

    if (profile.mode === 'paused') {
      gsap.killTweensOf(opacityProxyRef.current);
      gsap.to(opacityProxyRef.current, {
        value: 0,
        duration: 0.35,
        ease: 'power3.out',
        onUpdate: () => {
          engineRef.current?.setOpacity(opacityProxyRef.current.value);
        },
        onComplete: () => {
          engineRef.current?.setMode('paused');
        },
      });
      return;
    }

    activeEngine.setMode(profile.mode);
    activeEngine.setMorph(profile.targetMorph, profile.targetMorph, 0);

    gsap.killTweensOf(opacityProxyRef.current);
    gsap.to(opacityProxyRef.current, {
      value: profile.opacity,
      duration: 0.55,
      ease: 'power3.out',
      onUpdate: () => {
        engineRef.current?.setOpacity(opacityProxyRef.current.value);
      },
    });

    ScrollTrigger.refresh();
  }, [engine, entryResolved, pathname, preloaderDone]);

  const setMorphImmediate = useCallback(
    (from: AsciiMorphId, to: AsciiMorphId, progress: number) => {
      engineRef.current?.setMorph(from, to, progress);
    },
    [],
  );

  const setCanvasOpacity = useCallback((opacity: number) => {
    opacityProxyRef.current.value = opacity;
    engineRef.current?.setOpacity(opacity);
  }, []);

  const scrollTo = useCallback(
    (target: string | number, immediate = false) => {
      if (lenisRef.current) {
        lenisRef.current.scrollTo(target, {
          offset: typeof target === 'string' ? HEADER_OFFSET : 0,
          immediate,
        });
        return;
      }
      if (typeof target === 'number') {
        window.scrollTo({ top: target, behavior: immediate ? 'auto' : 'smooth' });
      } else {
        document.querySelector(target)?.scrollIntoView({
          behavior: immediate ? 'auto' : 'smooth',
        });
      }
    },
    [],
  );

  const handlePreloaderReveal = useCallback(() => {
    setHeroRevealed(true);
  }, []);

  const handlePreloaderComplete = useCallback(() => {
    const activeEngine = engineRef.current;
    if (activeEngine && pathname === '/') {
      activeEngine.setMode('active');
      activeEngine.setIntroState(INACTIVE_INTRO);
      activeEngine.setMorph(
        PRELOADER_CONFIG.targetMorph,
        PRELOADER_CONFIG.targetMorph,
        0,
      );
      activeEngine.setOpacity(PRELOADER_CONFIG.targetOpacity);
      opacityProxyRef.current.value = PRELOADER_CONFIG.targetOpacity;
    }
    markIntroSeen();
    setHeroRevealed(true);
    setPreloaderDone(true);
  }, [pathname]);

  const value = useMemo<MotionContextValue>(
    () => ({
      engine,
      preloaderDone,
      reducedMotion,
      scrollTo,
      setMorphImmediate,
      setCanvasOpacity,
    }),
    [engine, preloaderDone, reducedMotion, scrollTo, setCanvasOpacity, setMorphImmediate],
  );

  return (
    <MotionContext.Provider value={value}>
      {/* Skip-to-content accessibility link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[70] focus:border focus:border-crimson focus:bg-canvas focus:px-4 focus:py-2 focus:font-mono focus:text-xs focus:uppercase focus:tracking-[0.08em] focus:text-ink"
      >
        Skip to content
      </a>

      {/* Single persistent WebGL2 canvas mounted at root — zero reload on route changes */}
      <AsciiCanvas
        initialMorph={pathname === '/' ? 'wordmark' : resolveRouteProfile(pathname).targetMorph}
        initialOpacity={pathname === '/' ? 1 : resolveRouteProfile(pathname).opacity}
        externalDriver={true}
        onEngineReady={setEngine}
      />

      {!preloaderDone && (
        <Preloader
          engine={engine}
          started={entryResolved}
          onReveal={handlePreloaderReveal}
          onComplete={handlePreloaderComplete}
        />
      )}

      <div
        inert={!heroRevealed ? true : undefined}
        className={`${instantReveal ? '' : 'transition-opacity duration-500 '}${
          heroRevealed ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        <SiteHeader />
        <PrecisionReticle />
        <div className="relative z-10 min-h-dvh">{children}</div>
      </div>

      {/* Dead-code-eliminated in production builds */}
      <AsciiDebugOverlay engine={engine} />
    </MotionContext.Provider>
  );
}
