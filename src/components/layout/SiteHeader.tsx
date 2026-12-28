'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { useAudio } from '@/components/audio/AudioProvider';
import { useMotion } from '@/components/motion/MotionProvider';
import { SITE_CONFIG } from '@/config/site';

interface NavItem {
  readonly label: string;
  readonly href: string;
  readonly hash: string | null;
  readonly matchPrefix: string;
  readonly cursorTag: string;
}

interface SectionNavItem {
  readonly id: string;
  readonly index: string;
  readonly label: string;
}

const NAV_ITEMS: readonly NavItem[] = [
  { label: 'Work', href: '/#work', hash: '#work', matchPrefix: '/work', cursorTag: 'OPEN' },
  { label: 'Lab', href: '/lab', hash: null, matchPrefix: '/lab', cursorTag: 'OPEN' },
  { label: 'Contact', href: '/#contact', hash: '#contact', matchPrefix: '/#contact', cursorTag: 'NAV' },
];

const SECTION_NAV_ITEMS: readonly SectionNavItem[] = [
  { id: 'hero', index: '01', label: 'HERO' },
  { id: 'profile', index: '02', label: 'PROFILE' },
  { id: 'work', index: '03', label: 'WORK' },
  { id: 'lab', index: '04', label: 'LAB' },
  { id: 'contact', index: '05', label: 'CONTACT' },
];

const SECTION_ID_SET = new Set<string>(SECTION_NAV_ITEMS.map((item) => item.id));

function formatIstClock(date: Date): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: SITE_CONFIG.timezone,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);
}

function collectSectionElements(): HTMLElement[] {
  const byId = new Map<string, HTMLElement>();

  document.querySelectorAll<HTMLElement>('[data-morph-section]').forEach((el) => {
    const morphId = el.dataset.morphSection;
    if (morphId && SECTION_ID_SET.has(morphId) && !byId.has(morphId)) {
      byId.set(morphId, el);
    }
  });

  SECTION_NAV_ITEMS.forEach(({ id }) => {
    if (!byId.has(id)) {
      const el = document.getElementById(id);
      if (el) {
        byId.set(id, el);
      }
    }
  });

  return SECTION_NAV_ITEMS.map(({ id }) => byId.get(id)).filter(
    (el): el is HTMLElement => el !== undefined,
  );
}

function resolveElementSectionId(el: Element): string | null {
  const htmlEl = el as HTMLElement;
  const morphId = htmlEl.dataset?.morphSection;
  if (morphId && SECTION_ID_SET.has(morphId)) {
    return morphId;
  }
  if (el.id && SECTION_ID_SET.has(el.id)) {
    return el.id;
  }
  return null;
}

/**
 * Option A — Viewfinder / Corner Anchor Navigation.
 * - Zero horizontal top bar or pill chrome; only isolated corner anchors + right-edge dots.
 * - Top-left: crimson beacon + brand anchor.
 * - Top-right: Switzer nav links, IBM Plex Mono IST clock (md+), sharp 0px [SND: OFF/ON] toggle.
 * - Right edge (lg+, homepage only): 01 → 05 circular section dots with GPU hover/focus labels.
 * - Subtle 1px top-edge crimson scroll-progress thread (`scaleX` only).
 */
export function SiteHeader() {
  const pathname = usePathname();
  const { scrollTo } = useMotion();
  const { enabled, toggle, playToggleClick } = useAudio();

  const [istTime, setIstTime] = useState<string>('--:--:--');
  const [scrolled, setScrolled] = useState(false);
  const [activeSection, setActiveSection] = useState<string>('hero');
  const progressRef = useRef<HTMLDivElement | null>(null);

  const isHome = pathname === '/';

  // Live Mumbai IST clock (requestAnimationFrame avoids synchronous setState-in-effect)
  useEffect(() => {
    const update = () => setIstTime(formatIstClock(new Date()));
    const rafId = window.requestAnimationFrame(update);
    const id = window.setInterval(update, 1000);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearInterval(id);
    };
  }, []);

  // Scroll-linked top crimson progress thread + matte backing state for corner anchors
  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      if (raf !== 0) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        const y = window.scrollY;
        setScrolled(y > 72);
        const max = Math.max(
          1,
          document.documentElement.scrollHeight - window.innerHeight,
        );
        const ratio = Math.min(1, Math.max(0, y / max));
        if (progressRef.current) {
          progressRef.current.style.transform = `scaleX(${ratio})`;
        }
      });
    };

    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (raf !== 0) window.cancelAnimationFrame(raf);
    };
  }, [pathname]);

  // Track active homepage section for right-edge circular dots (01 → 05)
  useEffect(() => {
    if (!isHome) return;

    const elements = collectSectionElements();
    if (elements.length === 0) return;

    const intersecting = new Set<string>();

    const syncFromViewport = () => {
      const atBottom =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 8;
      if (atBottom) {
        const lastItem = SECTION_NAV_ITEMS[SECTION_NAV_ITEMS.length - 1];
        if (lastItem) setActiveSection(lastItem.id);
        return;
      }

      if (intersecting.size > 0) {
        for (let i = SECTION_NAV_ITEMS.length - 1; i >= 0; i -= 1) {
          const item = SECTION_NAV_ITEMS[i];
          if (item && intersecting.has(item.id)) {
            setActiveSection(item.id);
            return;
          }
        }
      }

      const midpoint = window.innerHeight * 0.45;
      const firstItem = SECTION_NAV_ITEMS[0];
      let current = firstItem ? firstItem.id : 'hero';
      for (const el of elements) {
        const id = resolveElementSectionId(el);
        if (!id) continue;
        if (el.getBoundingClientRect().top <= midpoint) {
          current = id;
        }
      }
      setActiveSection(current);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = resolveElementSectionId(entry.target);
          if (!id) continue;
          if (entry.isIntersecting) {
            intersecting.add(id);
          } else {
            intersecting.delete(id);
          }
        }
        syncFromViewport();
      },
      {
        rootMargin: '-38% 0px -38% 0px',
        threshold: [0, 0.1, 0.25],
      },
    );

    elements.forEach((el) => observer.observe(el));
    const initialRaf = window.requestAnimationFrame(syncFromViewport);

    // Ensure the last dot (05 CONTACT) activates even when a short footer never crosses the viewport mid-band
    let edgeRaf = 0;
    let wasAtBottom = false;
    const onScrollEdge = () => {
      if (edgeRaf !== 0) return;
      edgeRaf = window.requestAnimationFrame(() => {
        edgeRaf = 0;
        const atBottom =
          window.innerHeight + window.scrollY >=
          document.documentElement.scrollHeight - 8;
        if (atBottom && !wasAtBottom) {
          wasAtBottom = true;
          const lastItem = SECTION_NAV_ITEMS[SECTION_NAV_ITEMS.length - 1];
          if (lastItem) setActiveSection(lastItem.id);
        } else if (!atBottom && wasAtBottom) {
          wasAtBottom = false;
          syncFromViewport();
        }
      });
    };
    window.addEventListener('scroll', onScrollEdge, { passive: true });

    return () => {
      window.cancelAnimationFrame(initialRaf);
      if (edgeRaf !== 0) window.cancelAnimationFrame(edgeRaf);
      window.removeEventListener('scroll', onScrollEdge);
      observer.disconnect();
    };
  }, [isHome]);

  const handleHashClick =
    (hash: string | null) => (event: MouseEvent<HTMLAnchorElement>) => {
      if (hash && isHome) {
        event.preventDefault();
        scrollTo(hash);
      }
    };

  const handleSectionClick = (sectionId: string) => {
    playToggleClick();
    scrollTo(`#${sectionId}`);
  };

  return (
    <>
      {/* Subtle 1px top-edge scroll-progress thread (GPU scaleX only) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 z-50 h-px bg-transparent"
      >
        <div
          ref={progressRef}
          style={{ transform: 'scaleX(0)' }}
          className="h-full w-full origin-left bg-crimson will-change-transform"
        />
      </div>

      {/* Header holds two independent corner anchors — zero horizontal bar or pill chrome */}
      <header className="pointer-events-none">
        {/* Top-left corner anchor */}
        <Link
          href="/"
          data-cursor="HOME"
          aria-current={isHome ? 'page' : undefined}
          className={`pointer-events-auto fixed top-4 left-3 z-40 flex items-center gap-2 px-2 py-1.5 font-sans text-xs font-medium tracking-[-0.01em] text-ink transition-colors duration-200 hover:text-crimson-text sm:top-6 sm:left-6 sm:gap-2.5 sm:px-2.5 sm:text-sm ${
            scrolled ? 'bg-canvas/85' : 'bg-transparent'
          }`}
        >
          <span
            aria-hidden="true"
            className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-crimson"
          />
          <span className="whitespace-nowrap">
            {SITE_CONFIG.name.split(' ')[0]}
            <span className="hidden sm:inline">
              {' '}
              {SITE_CONFIG.name.split(' ').slice(1).join(' ')}
            </span>
          </span>
        </Link>

        {/* Top-right corner anchor */}
        <div
          className={`pointer-events-auto fixed top-4 right-3 z-40 flex items-center gap-2.5 px-2 py-1 transition-colors duration-200 sm:top-6 sm:right-6 sm:gap-5 sm:px-2.5 sm:py-1.5 ${
            scrolled ? 'bg-canvas/85' : 'bg-transparent'
          }`}
        >
          <nav
            aria-label="Primary navigation"
            className="flex items-center gap-2.5 sm:gap-5"
          >
            {NAV_ITEMS.map((item) => {
              const isActive =
                item.matchPrefix.startsWith('/') &&
                !item.matchPrefix.startsWith('/#') &&
                pathname.startsWith(item.matchPrefix);

              return (
                <Link
                  key={item.label}
                  href={item.href}
                  onClick={handleHashClick(item.hash)}
                  data-cursor={item.cursorTag}
                  aria-current={isActive ? 'page' : undefined}
                  className={`py-0.5 font-sans text-xs font-normal tracking-[-0.005em] whitespace-nowrap transition-colors sm:text-sm ${
                    isActive
                      ? 'text-crimson-text'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <span
            aria-label="Current time in Mumbai India Standard Time"
            className="hidden font-mono text-xs uppercase tracking-[0.08em] tabular-nums whitespace-nowrap text-muted md:inline-block"
          >
            BOM {istTime} IST
          </span>

          <button
            type="button"
            aria-pressed={enabled}
            data-cursor="TOGGLE"
            onClick={toggle}
            title={enabled ? 'Mute interface audio' : 'Enable interface audio'}
            className={`rounded-none border px-1.5 py-1 font-mono text-xs uppercase tracking-[0.04em] whitespace-nowrap transition-colors duration-200 sm:px-2 sm:tracking-[0.08em] ${
              enabled
                ? 'border-crimson/70 text-crimson-text hover:border-crimson'
                : 'border-hairline text-muted hover:border-crimson hover:text-ink'
            }`}
          >
            {enabled ? '[SND: ON]' : '[SND: OFF]'}
          </button>
        </div>
      </header>

      {/* Right-edge vertical circular section dots (desktop homepage only) */}
      {isHome && (
        <nav
          aria-label="Section navigation"
          className="fixed right-6 top-1/2 z-40 hidden -translate-y-1/2 flex-col items-end gap-3.5 lg:flex"
        >
          {SECTION_NAV_ITEMS.map((section) => {
            const isActive = activeSection === section.id;

            return (
              <button
                key={section.id}
                type="button"
                data-cursor="NAV"
                aria-label={`${section.index} ${section.label}`}
                aria-current={isActive ? 'location' : undefined}
                onClick={() => handleSectionClick(section.id)}
                className="group flex items-center justify-end gap-2.5 py-0.5 focus-visible:outline-offset-4"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none translate-x-1.5 bg-canvas/90 px-2 py-0.5 font-mono text-xs uppercase tracking-[0.08em] whitespace-nowrap text-ink opacity-0 transition-[opacity,transform] duration-200 ease-out will-change-[opacity,transform] group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100"
                >
                  {section.index} {section.label}
                </span>
                <span
                  aria-hidden="true"
                  className={`block h-2 w-2 shrink-0 rounded-full transition-[transform,background-color] duration-200 ease-out will-change-transform ${
                    isActive
                      ? 'scale-125 bg-crimson'
                      : 'scale-100 bg-muted/60 group-hover:bg-ink group-focus-visible:bg-ink'
                  }`}
                />
              </button>
            );
          })}
        </nav>
      )}
    </>
  );
}
