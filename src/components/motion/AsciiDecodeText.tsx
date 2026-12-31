'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ASCII_DENSITY_RAMP } from '@/types/ascii';

const DECODE_GLYPHS = `${ASCII_DENSITY_RAMP}/\\|_`;

export type DecodeTag = 'h1' | 'h2' | 'h3' | 'p' | 'span' | 'div';

export interface AsciiDecodeTextProps {
  readonly text: string;
  readonly as?: DecodeTag;
  readonly id?: string;
  readonly className?: string;
  /** Delay in ms before starting the transform once triggered. */
  readonly delayMs?: number;
  /** Total resolve duration in ms across the full string. */
  readonly durationMs?: number;
  /**
   * 'mount' plays once after `ready` becomes true (Hero).
   * 'inView' plays once when scrolled into view (Section headings / body).
   */
  readonly trigger?: 'mount' | 'inView';
  /** Gate mount triggers behind preloader completion. */
  readonly ready?: boolean;
  /** Optional hover micro-scramble (e.g., 180ms Lab table rows). */
  readonly replayOnHover?: boolean;
  readonly hoverDurationMs?: number;
  /** Optional crimson lead-edge glyph tint while actively decoding. */
  readonly crimsonLead?: boolean;
  /** Use uniform linear pacing instead of ease-out for steady letter-by-letter typewriter reveal. */
  readonly steady?: boolean;
}

function deterministicGlyph(index: number, tick: number): string {
  const n = Math.abs(Math.sin(index * 12.9898 + tick * 78.233) * 43758.5453);
  const idx = Math.floor((n - Math.floor(n)) * DECODE_GLYPHS.length);
  return DECODE_GLYPHS[idx] ?? '#';
}

/**
 * Once-per-element left-to-right ASCII letter-transform animation.
 * Renders real text via `sr-only` for screen readers and SEO crawlers while
 * animating an `aria-hidden` monospace glyph wave — zero layout shift,
 * honors `prefers-reduced-motion: reduce`, and cleans up cleanly on unmount.
 */
export function AsciiDecodeText({
  text,
  as = 'span',
  id,
  className = '',
  delayMs = 0,
  durationMs = 1350,
  trigger = 'inView',
  ready = true,
  replayOnHover = false,
  hoverDurationMs = 180,
  crimsonLead = true,
  steady = false,
}: AsciiDecodeTextProps) {
  const containerRef = useRef<HTMLElement | null>(null);
  const hasPlayedRef = useRef(false);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);

  const [displayText, setDisplayText] = useState<string>(text);
  const [leadIndex, setLeadIndex] = useState<number>(-1);

  const cancelActive = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const runDecode = useCallback(
    (activeDurationMs: number, activeDelayMs: number) => {
      cancelActive();

      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (prefersReduced || text.length === 0) {
        rafRef.current = window.requestAnimationFrame(() => {
          rafRef.current = null;
          setDisplayText(text);
          setLeadIndex(-1);
        });
        return;
      }

      const startAnimation = () => {
        const startMs = performance.now();
        const totalChars = text.length;

        const step = (nowMs: number) => {
          const elapsed = nowMs - startMs;
          const progress = Math.min(1, Math.max(0, elapsed / activeDurationMs));
          // Weighted architectural ease — steady, deliberate letter-by-letter reveal
          const eased = steady ? progress : 1 - Math.pow(1 - progress, 2.15);
          const resolvedCount = Math.floor(eased * totalChars);
          // Slower flip rate (~72ms) so each ASCII glyph transformation reads clearly
          const tick = Math.floor(elapsed / 72);

          let next = '';
          const frontierEnd = Math.min(totalChars, resolvedCount + 3);

          for (let i = 0; i < totalChars; i += 1) {
            const ch = text[i] ?? '';
            if (ch === ' ' || ch === '\n') {
              next += ch;
            } else if (i < resolvedCount) {
              next += ch;
            } else if (i < frontierEnd) {
              next += deterministicGlyph(i, tick);
            } else {
              // Subtle pre-resolve dot placeholder preserves exact horizontal rhythm
              next += '.';
            }
          }

          setDisplayText(next);
          setLeadIndex(progress < 1 ? resolvedCount : -1);

          if (progress < 1) {
            rafRef.current = window.requestAnimationFrame(step);
          } else {
            rafRef.current = null;
            setDisplayText(text);
            setLeadIndex(-1);
          }
        };

        rafRef.current = window.requestAnimationFrame(step);
      };

      if (activeDelayMs > 0) {
        timerRef.current = window.setTimeout(startAnimation, activeDelayMs);
      } else {
        startAnimation();
      }
    },
    [cancelActive, steady, text],
  );

  // One-shot trigger effect (strictly once per mounted text element)
  useEffect(() => {
    if (hasPlayedRef.current || !ready) return;

    if (trigger === 'mount') {
      hasPlayedRef.current = true;
      runDecode(durationMs, delayMs);
      return cancelActive;
    }

    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      hasPlayedRef.current = true;
      runDecode(durationMs, delayMs);
      return cancelActive;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry?.isIntersecting || hasPlayedRef.current) return;
        hasPlayedRef.current = true;
        observer.disconnect();
        runDecode(durationMs, delayMs);
      },
      { threshold: 0.2 },
    );

    observer.observe(node);
    return () => {
      observer.disconnect();
      cancelActive();
    };
  }, [cancelActive, delayMs, durationMs, ready, runDecode, trigger]);

  const handleMouseEnter = () => {
    if (!replayOnHover) return;
    runDecode(hoverDurationMs, 0);
  };

  // Render crisp visual split so the active decoding frontier can tint crimson
  const renderVisual = () => {
    if (!crimsonLead || leadIndex < 0 || leadIndex >= displayText.length) {
      return displayText;
    }
    const resolved = displayText.slice(0, leadIndex);
    const frontier = displayText.slice(
      leadIndex,
      Math.min(displayText.length, leadIndex + 2),
    );
    const tail = displayText.slice(leadIndex + frontier.length);
    return (
      <>
        {resolved}
        <span className="text-crimson">{frontier}</span>
        {tail}
      </>
    );
  };

  const commonProps = {
    id,
    className,
    onMouseEnter: replayOnHover ? handleMouseEnter : undefined,
  };

  const inner = (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">{renderVisual()}</span>
    </>
  );

  switch (as) {
    case 'h1':
      return (
        <h1 ref={(el) => { containerRef.current = el; }} {...commonProps}>
          {inner}
        </h1>
      );
    case 'h2':
      return (
        <h2 ref={(el) => { containerRef.current = el; }} {...commonProps}>
          {inner}
        </h2>
      );
    case 'h3':
      return (
        <h3 ref={(el) => { containerRef.current = el; }} {...commonProps}>
          {inner}
        </h3>
      );
    case 'p':
      return (
        <p ref={(el) => { containerRef.current = el; }} {...commonProps}>
          {inner}
        </p>
      );
    case 'div':
      return (
        <div ref={(el) => { containerRef.current = el; }} {...commonProps}>
          {inner}
        </div>
      );
    default:
      return (
        <span ref={(el) => { containerRef.current = el; }} {...commonProps}>
          {inner}
        </span>
      );
  }
}
