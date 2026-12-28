'use client';

import gsap from 'gsap';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

function subscribeMedia(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const mqFine = window.matchMedia('(pointer: fine)');
  const mqReduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  mqFine.addEventListener('change', callback);
  mqReduced.addEventListener('change', callback);
  return () => {
    mqFine.removeEventListener('change', callback);
    mqReduced.removeEventListener('change', callback);
  };
}

function getIsFinePointer(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(pointer: fine)').matches &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Precision crosshair reticle (`+`) strictly for fine-pointer devices.
 * Clamped gentle magnetic pull (never yanks away on wide table rows!).
 */
export function PrecisionReticle() {
  const isFine = useSyncExternalStore(subscribeMedia, getIsFinePointer, () => false);
  const reticleRef = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);
  const [hoverTag, setHoverTag] = useState<string | null>(null);

  useEffect(() => {
    if (!isFine) return;
    const node = reticleRef.current;
    if (!node) return;

    document.documentElement.classList.add('reticle-active');

    const moveX = gsap.quickTo(node, 'x', { duration: 0.14, ease: 'power3.out' });
    const moveY = gsap.quickTo(node, 'y', { duration: 0.14, ease: 'power3.out' });

    const onPointerMove = (event: PointerEvent) => {
      setVisible(true);

      const target = (event.target as Element | null)?.closest(
        '[data-cursor], a, button, [role="button"]',
      ) as HTMLElement | null;

      if (target) {
        const explicitTag = target.getAttribute('data-cursor');
        const fallbackTag =
          target.tagName === 'BUTTON' ? 'CLICK' : target.tagName === 'A' ? 'OPEN' : 'LOCK';
        setHoverTag((explicitTag ?? fallbackTag).toUpperCase());

        const rect = target.getBoundingClientRect();
        // Only apply subtle magnetic pull on compact controls (never full-width rows!)
        if (rect.width <= 240 && rect.height <= 100) {
          const cx = rect.left + rect.width * 0.5;
          const cy = rect.top + rect.height * 0.5;
          const pullX = Math.max(-14, Math.min(14, (cx - event.clientX) * 0.22));
          const pullY = Math.max(-14, Math.min(14, (cy - event.clientY) * 0.22));
          moveX(event.clientX + pullX);
          moveY(event.clientY + pullY);
        } else {
          moveX(event.clientX);
          moveY(event.clientY);
        }
      } else {
        setHoverTag(null);
        moveX(event.clientX);
        moveY(event.clientY);
      }
    };

    const onPointerLeave = () => {
      setVisible(false);
      setHoverTag(null);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('pointerleave', onPointerLeave);

    return () => {
      document.documentElement.classList.remove('reticle-active');
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerleave', onPointerLeave);
    };
  }, [isFine]);

  if (!isFine) return null;

  const isLocked = hoverTag !== null;

  return (
    <div
      ref={reticleRef}
      aria-hidden="true"
      className={`pointer-events-none fixed top-0 left-0 z-[60] -translate-x-1/2 -translate-y-1/2 transition-opacity duration-150 ${
        visible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      <div className="relative flex items-center justify-center">
        <span
          className={`block h-px transition-all duration-150 ${
            isLocked ? 'w-3.5 bg-crimson' : 'w-2 bg-ink'
          }`}
        />
        <span
          className={`absolute block w-px transition-all duration-150 ${
            isLocked ? 'h-3.5 bg-crimson' : 'h-2 bg-ink'
          }`}
        />
        {hoverTag && (
          <span className="absolute top-3.5 left-3.5 whitespace-nowrap border border-crimson bg-canvas px-1.5 py-0.5 font-mono text-[10px] tracking-[0.08em] text-crimson-text uppercase">
            [{hoverTag}]
          </span>
        )}
      </div>
    </div>
  );
}
