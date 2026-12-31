'use client';

import gsap from 'gsap';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { useAudio } from '@/components/audio/AudioProvider';
import { PRELOADER_CONFIG } from '@/config/ascii-choreography';
import { markIntroSeen, shouldBypassIntroForDevice } from '@/lib/ascii/quality';
import type { AsciiEngineController } from '@/lib/ascii/engine';
import type { AsciiIntroState } from '@/types/ascii';

interface PreloaderProps {
  readonly engine: AsciiEngineController | null;
  readonly started?: boolean;
  readonly onReveal?: () => void;
  readonly onComplete: () => void;
}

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

/**
 * Pure WebGL2 16-Worm Elliptical Swarm -> Letter Fill -> Central Spring Burp ->
 * Crimson Sweep -> Gargantua Black Hole -> White Hole Eruption -> Dipole Iron-Filings Crystal Intro.
 * Zero DOM overlay, zero brackets.
 *
 * Cold-load fix: primes frame 0 immediately while gated behind the audio entry overlay,
 * then waits 2 painted animation frames after `started === true` so shader compilation
 * never swallows Act 1 on first load.
 */
export function Preloader({
  engine,
  started = true,
  onReveal,
  onComplete,
}: PreloaderProps) {
  const { playIntroCue, updateBlackHoleTension, silenceIntroTension } = useAudio();

  const engineRef = useRef<AsciiEngineController | null>(engine);
  const onRevealRef = useRef(onReveal);
  const onCompleteRef = useRef(onComplete);
  const playIntroCueRef = useRef(playIntroCue);
  const updateBlackHoleTensionRef = useRef(updateBlackHoleTension);
  const silenceIntroTensionRef = useRef(silenceIntroTension);
  const finishedRef = useRef(false);
  const timelineStartedRef = useRef(false);

  useEffect(() => {
    engineRef.current = engine;
  }, [engine]);

  useEffect(() => {
    onRevealRef.current = onReveal;
  }, [onReveal]);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    playIntroCueRef.current = playIntroCue;
    updateBlackHoleTensionRef.current = updateBlackHoleTension;
    silenceIntroTensionRef.current = silenceIntroTension;
  }, [playIntroCue, silenceIntroTension, updateBlackHoleTension]);

  // Prime frame 0 cleanly while awaiting `started === true` (zero premature crystal/wordmark flash)
  useLayoutEffect(() => {
    engineRef.current = engine;
    if (finishedRef.current || timelineStartedRef.current || !engine) return;

    const prefersReduced = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    if (prefersReduced || shouldBypassIntroForDevice(engine.gpuRenderer)) return;

    engine.setMode('active');
    engine.setMorph('wordmark', 'wordmark', 0);
    engine.setOpacity(1);
    engine.setIntroState(PRIMED_INTRO);
  }, [engine]);

  useEffect(() => {
    if (finishedRef.current) return;

    const prefersReduced = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;

    if (prefersReduced || shouldBypassIntroForDevice(engine?.gpuRenderer)) {
      markIntroSeen();
      finishedRef.current = true;
      silenceIntroTensionRef.current();
      engineRef.current?.setIntroState(INACTIVE_INTRO);
      engineRef.current?.setMorph(
        PRELOADER_CONFIG.targetMorph,
        PRELOADER_CONFIG.targetMorph,
        0,
      );
      engineRef.current?.setOpacity(PRELOADER_CONFIG.targetOpacity);
      onRevealRef.current?.();
      onCompleteRef.current();
      return;
    }

    if (!engine || !started || timelineStartedRef.current) return;

    const state = {
      wormCrawl: 0,
      letterReveal: 0,
      letterBurp: 0,
      crimsonSweep: 0,
      blackHole: 0,
      bhRise: 0,
      whiteHoleBurst: 0,
      magnetPull: 0,
    };

    const pushIntro = () => {
      engineRef.current?.setIntroState({
        active: true,
        wormCrawl: state.wormCrawl,
        letterReveal: state.letterReveal,
        letterBurp: state.letterBurp,
        crimsonSweep: state.crimsonSweep,
        blackHole: state.blackHole,
        bhRise: state.bhRise,
        whiteHoleBurst: state.whiteHoleBurst,
        magnetPull: state.magnetPull,
      });
    };

    // Ensure frame 0 is dark/primed before the 2-rAF shader warm-up
    engine.setMode('active');
    engine.setMorph('wordmark', 'wordmark', 0);
    engine.setOpacity(1);
    pushIntro();

    let cancelled = false;
    let revealed = false;
    let crystalLocked = false;
    let raf1 = 0;
    let raf2 = 0;
    let tl: gsap.core.Timeline | null = null;

    // Wait 2 animation frames so cold first-load WebGL2 compilation finishes BEFORE t = 0 begins!
    raf1 = window.requestAnimationFrame(() => {
      if (cancelled) return;
      raf2 = window.requestAnimationFrame(() => {
        if (cancelled || finishedRef.current) return;
        timelineStartedRef.current = true;
        gsap.ticker.lagSmoothing(0);

        tl = gsap.timeline({
          onComplete: () => {
            markIntroSeen();
            finishedRef.current = true;
            silenceIntroTensionRef.current();
            engineRef.current?.setIntroState(INACTIVE_INTRO);
            engineRef.current?.setMorph(
              PRELOADER_CONFIG.targetMorph,
              PRELOADER_CONFIG.targetMorph,
              0,
            );
            engineRef.current?.setOpacity(PRELOADER_CONFIG.targetOpacity);
            if (!revealed) {
              revealed = true;
              onRevealRef.current?.();
            }
            onCompleteRef.current();
          },
        });

        // Act 1 (0.00s -> 2.45s): 16 elliptical ASCII worms emerge from top half into all 8 letters
        tl.to(
          state,
          {
            wormCrawl: 1,
            duration: 2.45,
            ease: 'power1.inOut',
            onStart: () => {
              playIntroCueRef.current('wormSwarm');
            },
            onUpdate: pushIntro,
          },
          0,
        )
          // Act 2 (1.55s -> 3.45s): Worms pour ASCII matter filling each letter block outward
          .to(
            state,
            {
              letterReveal: 1,
              duration: 1.9,
              ease: 'power2.out',
              onUpdate: pushIntro,
            },
            1.55,
          )
          // Act 2b (3.35s -> 4.15s): Central spring burp emergence shockwave from (0.0, 0.0)
          .to(
            state,
            {
              letterBurp: 1,
              duration: 0.8,
              ease: 'power2.out',
              onStart: () => {
                playIntroCueRef.current('letterBurp');
              },
              onUpdate: pushIntro,
            },
            3.35,
          )
          // Act 3 (4.15s -> 4.68s): Smooth crimson sweep (#EDEDEB -> #D92638) across all 8 letters
          .to(
            state,
            {
              crimsonSweep: 1,
              duration: 0.53,
              ease: 'power2.inOut',
              onStart: () => {
                playIntroCueRef.current('crimsonSweep');
              },
              onUpdate: pushIntro,
            },
            4.15,
          )
          // Act 4 (4.68s -> 6.80s): Crimson matrix-out funnels all 8 letters into bottom-right BH
          .to(
            state,
            {
              blackHole: 1,
              duration: 2.12,
              ease: 'power1.inOut',
              onStart: () => {
                playIntroCueRef.current('matrixOut');
              },
              onUpdate: () => {
                pushIntro();
                updateBlackHoleTensionRef.current(
                  state.blackHole,
                  state.bhRise,
                  state.whiteHoleBurst,
                );
              },
            },
            4.68,
          )
          // Act 5A+5B (6.80s -> 12.40s): Extended 5.6s quasar spin-up + recollimation pinch + violent m=1 kink instability
          .to(
            state,
            {
              bhRise: 1,
              duration: 5.6,
              ease: 'power1.in',
              onUpdate: () => {
                pushIntro();
                updateBlackHoleTensionRef.current(
                  state.blackHole,
                  state.bhRise,
                  state.whiteHoleBurst,
                );
              },
            },
            6.8,
          )
          .call(
            () => {
              playIntroCueRef.current('quasarInstability');
            },
            [],
            9.55,
          )
          // Act 6 (12.40s -> 13.70s): Magnetic reconnection blowout — zero white-hole crossfade!
          .to(
            state,
            {
              whiteHoleBurst: 1,
              duration: 1.3,
              ease: 'power2.out',
              onStart: () => {
                playIntroCueRef.current('whiteHoleErupt');
              },
              onUpdate: () => {
                pushIntro();
                updateBlackHoleTensionRef.current(
                  state.blackHole,
                  state.bhRise,
                  state.whiteHoleBurst,
                );
              },
            },
            12.4,
          )
          // Act 7 (13.70s -> 15.35s): Dipole iron-filings pull merges everything into Hero 3D Crystal Monolith
          .to(
            state,
            {
              magnetPull: 1,
              duration: 1.65,
              ease: 'power2.inOut',
              onStart: () => {
                playIntroCueRef.current('magnetPull');
              },
              onUpdate: pushIntro,
            },
            13.7,
          )
          .call(
            () => {
              if (crystalLocked) return;
              crystalLocked = true;
              playIntroCueRef.current('crystalLock');
              silenceIntroTensionRef.current();
            },
            [],
            15.05,
          );
      });
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
      tl?.kill();
      if (!finishedRef.current) {
        timelineStartedRef.current = false;
      }
      silenceIntroTensionRef.current();
    };
  }, [engine, started]);

  return null;
}
