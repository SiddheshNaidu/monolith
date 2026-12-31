'use client';

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAudio } from '@/components/audio/AudioProvider';
import { BridgeBandSection } from '@/components/home/BridgeBandSection';
import { ContactFooterSection } from '@/components/home/ContactFooterSection';
import { HeroSection } from '@/components/home/HeroSection';
import { LabPreviewSection } from '@/components/home/LabPreviewSection';
import { ProfileSection } from '@/components/home/ProfileSection';
import { SelectedWorkSection } from '@/components/home/SelectedWorkSection';
import { useMotion } from '@/components/motion/MotionProvider';
import type { AsciiMorphId } from '@/types/ascii';
import type { LabEntry, ProjectEntry } from '@/types/content';

gsap.registerPlugin(ScrollTrigger);

export interface HomeExperienceProps {
  readonly projects: readonly ProjectEntry[];
  readonly labEntries: readonly LabEntry[];
}

interface MorphSegment {
  readonly selector: string;
  readonly start: string;
  readonly end: string;
  readonly fromMorph: AsciiMorphId;
  readonly toMorph: AsciiMorphId;
  readonly fromOpacity: number;
  readonly toOpacity: number;
  readonly workIndex?: number;
}

interface CurrentCanvasState {
  morph: AsciiMorphId;
  opacity: number;
}

const MORPH_OPACITY = {
  shield: 1.0,
  wave: 0.46,
  project: 0.88,
  packetFlow: 0.42,
  labGrid: 0.16,
  wordmark: 0.92,
} as const;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function buildSegments(
  projects: readonly ProjectEntry[],
  isDesktop: boolean,
  isPhone: boolean,
): MorphSegment[] {
  const segments: MorphSegment[] = [
    {
      selector: '#profile',
      start: 'top 92%',
      end: 'top 28%',
      fromMorph: 'shield',
      toMorph: 'wave',
      fromOpacity: MORPH_OPACITY.shield,
      toOpacity: MORPH_OPACITY.wave,
    },
  ];

  let prevMorph: AsciiMorphId = 'wave';
  let prevOpacity: number = MORPH_OPACITY.wave;

  projects.forEach((project, index) => {
    const selector =
      index === 0
        ? '#work'
        : isDesktop
          ? `[data-work-index="${index}"]`
          : `[data-work-mobile-index="${index}"]`;

    segments.push({
      selector,
      start: index === 0 ? 'top 90%' : 'top 84%',
      end: index === 0 ? 'top 30%' : 'top 32%',
      fromMorph: prevMorph,
      toMorph: project.morphId,
      fromOpacity: prevOpacity,
      toOpacity: MORPH_OPACITY.project,
      workIndex: index,
    });

    prevMorph = project.morphId;
    prevOpacity = MORPH_OPACITY.project;
  });

  segments.push(
    {
      selector: '#bridge',
      start: 'top 92%',
      end: 'top 38%',
      fromMorph: prevMorph,
      toMorph: 'packet-flow',
      fromOpacity: prevOpacity,
      toOpacity: MORPH_OPACITY.packetFlow,
    },
    {
      selector: '#lab',
      start: 'top 92%',
      end: 'top 38%',
      fromMorph: 'packet-flow',
      toMorph: 'lab-grid',
      fromOpacity: MORPH_OPACITY.packetFlow,
      toOpacity: MORPH_OPACITY.labGrid,
    },
    {
      selector: '#contact',
      start: 'top 88%',
      end: 'top 22%',
      fromMorph: 'lab-grid',
      toMorph: isPhone ? 'lab-grid' : 'wordmark',
      fromOpacity: MORPH_OPACITY.labGrid,
      toOpacity: isPhone ? MORPH_OPACITY.labGrid : MORPH_OPACITY.wordmark,
    },
  );

  return segments;
}

export function HomeExperience({ projects, labEntries }: HomeExperienceProps) {
  const {
    engine,
    preloaderDone,
    reducedMotion,
    setMorphImmediate,
    setCanvasOpacity,
  } = useMotion();
  const { updateMorphSweep, playMorphLock, silenceMorphSweep } = useAudio();

  const rootRef = useRef<HTMLDivElement | null>(null);
  const [activeProjectIndex, setActiveProjectIndex] = useState(0);

  const canvasStateRef = useRef<CurrentCanvasState>({
    morph: 'shield',
    opacity: MORPH_OPACITY.shield,
  });
  const lastSettledMorphRef = useRef<AsciiMorphId>('shield');
  const lastMorphSampleRef = useRef<{ progress: number; timeMs: number }>({
    progress: 0,
    timeMs: 0,
  });
  const hoverTweenRef = useRef<gsap.core.Tween | null>(null);
  const updateMorphSweepRef = useRef(updateMorphSweep);
  const playMorphLockRef = useRef(playMorphLock);
  const silenceMorphSweepRef = useRef(silenceMorphSweep);

  useEffect(() => {
    updateMorphSweepRef.current = updateMorphSweep;
    playMorphLockRef.current = playMorphLock;
    silenceMorphSweepRef.current = silenceMorphSweep;
  }, [playMorphLock, silenceMorphSweep, updateMorphSweep]);

  const killHoverTween = useCallback(() => {
    if (hoverTweenRef.current) {
      hoverTweenRef.current.kill();
      hoverTweenRef.current = null;
    }
  }, []);

  const handleProjectInspect = useCallback(
    (index: number) => {
      const target = projects[index];
      if (!target) return;

      setActiveProjectIndex(index);

      if (!preloaderDone || !engine) return;

      const fromMorph = canvasStateRef.current.morph;
      const toMorph = target.morphId;

      killHoverTween();

      if (reducedMotion || fromMorph === toMorph) {
        setMorphImmediate(toMorph, toMorph, 0);
        setCanvasOpacity(MORPH_OPACITY.project);
        canvasStateRef.current = { morph: toMorph, opacity: MORPH_OPACITY.project };
        if (lastSettledMorphRef.current !== toMorph) {
          lastSettledMorphRef.current = toMorph;
          playMorphLockRef.current(toMorph);
        }
        return;
      }

      const proxy = { t: 0, opacity: canvasStateRef.current.opacity };
      hoverTweenRef.current = gsap.to(proxy, {
        t: 1,
        opacity: MORPH_OPACITY.project,
        duration: 0.38,
        ease: 'power3.out',
        onUpdate: () => {
          setMorphImmediate(fromMorph, toMorph, proxy.t);
          setCanvasOpacity(proxy.opacity);
          updateMorphSweepRef.current(proxy.t, 1.0);
          canvasStateRef.current = {
            morph: proxy.t >= 0.5 ? toMorph : fromMorph,
            opacity: proxy.opacity,
          };
        },
        onComplete: () => {
          setMorphImmediate(toMorph, toMorph, 0);
          setCanvasOpacity(MORPH_OPACITY.project);
          canvasStateRef.current = { morph: toMorph, opacity: MORPH_OPACITY.project };
          silenceMorphSweepRef.current();
          if (lastSettledMorphRef.current !== toMorph) {
            lastSettledMorphRef.current = toMorph;
            playMorphLockRef.current(toMorph);
          }
          hoverTweenRef.current = null;
        },
      });
    },
    [engine, killHoverTween, preloaderDone, projects, reducedMotion, setCanvasOpacity, setMorphImmediate],
  );

  // Register 8-target ScrollTrigger morph choreography AFTER MotionProvider's cleanup effect finishes
  useEffect(() => {
    if (!preloaderDone || !engine) return;

    const rootNode = rootRef.current;
    if (!rootNode) return;

    let cancelled = false;
    let ctx: gsap.Context | null = null;
    let mm: gsap.MatchMedia | null = null;

    // Defer one animation frame so MotionProvider's preloaderDone/pathname effect
    // completes its ScrollTrigger.getAll().kill() sweep before we attach homepage triggers.
    const rafId = window.requestAnimationFrame(() => {
      if (cancelled) return;

      ctx = gsap.context(() => {
        mm = gsap.matchMedia();

        mm.add(
          {
            isDesktop: '(min-width: 1024px)',
            isMobile: '(max-width: 1023px)',
            isPhone: '(max-width: 639px)',
          },
          (matchCtx) => {
            const isDesktop = Boolean(matchCtx.conditions?.isDesktop);
            const isPhone = Boolean(matchCtx.conditions?.isPhone);
            const segments = buildSegments(projects, isDesktop, isPhone);
            const bound: Array<{
              readonly seg: MorphSegment;
              readonly trig: ScrollTrigger;
            }> = [];

            const syncFromScroll = (allowAudio = true) => {
              let applied = false;
              let nextWorkIndex: number | null = null;

              for (let i = bound.length - 1; i >= 0; i -= 1) {
                const entry = bound[i];
                if (!entry) continue;
                const { trig, seg } = entry;

                if (trig.progress > 0) {
                  if (reducedMotion) {
                    const snapMorph = trig.progress >= 0.35 ? seg.toMorph : seg.fromMorph;
                    const snapOpacity =
                      trig.progress >= 0.35 ? seg.toOpacity : seg.fromOpacity;
                    setMorphImmediate(snapMorph, snapMorph, 0);
                    setCanvasOpacity(snapOpacity);
                    canvasStateRef.current = {
                      morph: snapMorph,
                      opacity: snapOpacity,
                    };
                    if (allowAudio && lastSettledMorphRef.current !== snapMorph) {
                      lastSettledMorphRef.current = snapMorph;
                      playMorphLockRef.current(snapMorph);
                    }
                  } else if (trig.progress >= 1) {
                    setMorphImmediate(seg.toMorph, seg.toMorph, 0);
                    setCanvasOpacity(seg.toOpacity);
                    canvasStateRef.current = {
                      morph: seg.toMorph,
                      opacity: seg.toOpacity,
                    };
                    if (allowAudio) {
                      silenceMorphSweepRef.current();
                      if (lastSettledMorphRef.current !== seg.toMorph) {
                        lastSettledMorphRef.current = seg.toMorph;
                        playMorphLockRef.current(seg.toMorph);
                      }
                    }
                  } else {
                    const blendedOpacity = lerp(
                      seg.fromOpacity,
                      seg.toOpacity,
                      trig.progress,
                    );
                    setMorphImmediate(seg.fromMorph, seg.toMorph, trig.progress);
                    setCanvasOpacity(blendedOpacity);
                    canvasStateRef.current = {
                      morph: trig.progress >= 0.5 ? seg.toMorph : seg.fromMorph,
                      opacity: blendedOpacity,
                    };
                    if (allowAudio) {
                      const nowMs = performance.now();
                      const dt = Math.max(
                        0.016,
                        (nowMs - lastMorphSampleRef.current.timeMs) / 1000,
                      );
                      const vel =
                        (trig.progress - lastMorphSampleRef.current.progress) / dt;
                      lastMorphSampleRef.current = {
                        progress: trig.progress,
                        timeMs: nowMs,
                      };
                      updateMorphSweepRef.current(trig.progress, vel);
                    }
                  }

                  if (seg.workIndex !== undefined) {
                    nextWorkIndex = seg.workIndex;
                  }
                  applied = true;
                  break;
                }
              }

              if (!applied) {
                setMorphImmediate('shield', 'shield', 0);
                setCanvasOpacity(MORPH_OPACITY.shield);
                canvasStateRef.current = {
                  morph: 'shield',
                  opacity: MORPH_OPACITY.shield,
                };
                if (allowAudio) {
                  silenceMorphSweepRef.current();
                  if (lastSettledMorphRef.current !== 'shield') {
                    lastSettledMorphRef.current = 'shield';
                    playMorphLockRef.current('shield');
                  }
                }
                nextWorkIndex = 0;
              }

              if (nextWorkIndex !== null) {
                setActiveProjectIndex(nextWorkIndex);
              }
            };

            segments.forEach((seg) => {
              const targetEl = rootNode.querySelector(seg.selector);
              if (!targetEl) return;

              const trigger = ScrollTrigger.create({
                trigger: targetEl,
                start: seg.start,
                end: seg.end,
                scrub: !reducedMotion,
                onUpdate: () => {
                  killHoverTween();
                  syncFromScroll();
                },
                onEnter: () => {
                  if (reducedMotion) {
                    setMorphImmediate(seg.toMorph, seg.toMorph, 0);
                    setCanvasOpacity(seg.toOpacity);
                    canvasStateRef.current = {
                      morph: seg.toMorph,
                      opacity: seg.toOpacity,
                    };
                    if (seg.workIndex !== undefined) {
                      setActiveProjectIndex(seg.workIndex);
                    }
                  }
                },
                onLeaveBack: () => {
                  if (reducedMotion) {
                    setMorphImmediate(seg.fromMorph, seg.fromMorph, 0);
                    setCanvasOpacity(seg.fromOpacity);
                    canvasStateRef.current = {
                      morph: seg.fromMorph,
                      opacity: seg.fromOpacity,
                    };
                    if (seg.workIndex !== undefined) {
                      setActiveProjectIndex(Math.max(0, seg.workIndex - 1));
                    }
                  }
                },
              });

              bound.push({ seg, trig: trigger });
            });

            ScrollTrigger.refresh();
            syncFromScroll(false);
          },
        );
      }, rootNode);
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      killHoverTween();
      silenceMorphSweepRef.current();
      mm?.revert();
      ctx?.revert();
    };
  }, [engine, killHoverTween, preloaderDone, projects, reducedMotion, setCanvasOpacity, setMorphImmediate]);

  return (
    <div ref={rootRef} className="relative min-h-dvh">
      <main id="main-content">
        <HeroSection />
        <ProfileSection />
        <SelectedWorkSection
          projects={projects}
          activeIndex={activeProjectIndex}
          onProjectInspect={handleProjectInspect}
        />
        <BridgeBandSection />
        <LabPreviewSection entries={labEntries} />
      </main>
      <ContactFooterSection />
    </div>
  );
}
