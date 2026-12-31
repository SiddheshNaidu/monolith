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
 * Caches hovered control rects on enter and invalidates only on resize/scroll settle
 * so pointermove never forces synchronous layout reads.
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

    let isVisible = false;
    let currentTag: string | null = null;
    let cachedTarget: HTMLElement | null = null;
    let cachedRect: DOMRect | null = null;
    let rectDirty = true;
    let scrollSettleTimer: number | null = null;

    const markDirty = () => {
      rectDirty = true;
    };

    const onScroll = () => {
      rectDirty = true;
      if (scrollSettleTimer !== null) {
        window.clearTimeout(scrollSettleTimer);
      }
      scrollSettleTimer = window.setTimeout(() => {
        scrollSettleTimer = null;
        if (cachedTarget && cachedTarget.isConnected) {
          cachedRect = cachedTarget.getBoundingClientRect();
          rectDirty = false;
        }
      }, 90);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!isVisible) {
        isVisible = true;
        setVisible(true);
      }

      const target = (event.target as Element | null)?.closest(
        '[data-cursor], a, button, [role="button"]',
      ) as HTMLElement | null;

      if (target) {
        if (target !== cachedTarget) {
          cachedTarget = target;
          cachedRect = target.getBoundingClientRect();
          rectDirty = false;
          const explicitTag = target.getAttribute('data-cursor');
          const nextTag = (
            explicitTag ??
            (target.tagName === 'BUTTON' ? 'CLICK' : target.tagName === 'A' ? 'OPEN' : 'LOCK')
          ).toUpperCase();
          if (nextTag !== currentTag) {
            currentTag = nextTag;
            setHoverTag(nextTag);
          }
        } else if (rectDirty && scrollSettleTimer === null) {
          cachedRect = target.getBoundingClientRect();
          rectDirty = false;
        }

        const rect = cachedRect;
        if (rect && rect.width <= 240 && rect.height <= 100) {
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
        if (cachedTarget !== null) {
          cachedTarget = null;
          cachedRect = null;
          rectDirty = false;
        }
        if (currentTag !== null) {
          currentTag = null;
          setHoverTag(null);
        }
        moveX(event.clientX);
        moveY(event.clientY);
      }
    };

    const onPointerLeave = () => {
      cachedTarget = null;
      cachedRect = null;
      if (isVisible) {
        isVisible = false;
        setVisible(false);
      }
      if (currentTag !== null) {
        currentTag = null;
        setHoverTag(null);
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('resize', markDirty, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('pointerleave', onPointerLeave);

    return () => {
      document.documentElement.classList.remove('reticle-active');
      if (scrollSettleTimer !== null) window.clearTimeout(scrollSettleTimer);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', markDirty);
      window.removeEventListener('scroll', onScroll);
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
