'use client';

import Link from 'next/link';
import type { MouseEvent } from 'react';
import { AsciiDecodeText } from '@/components/motion/AsciiDecodeText';
import { useMotion } from '@/components/motion/MotionProvider';
import { SITE_CONFIG } from '@/config/site';

export function HeroSection() {
  const { preloaderDone, scrollTo } = useMotion();

  const handleWorkClick = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    scrollTo('#work');
  };

  return (
    <section
      id="hero"
      data-morph-section="hero"
      aria-label="Introduction"
      className="swiss-container relative flex min-h-dvh flex-col justify-between pt-[calc(var(--header-height)+2rem)] pb-8"
    >
      <div className="swiss-grid my-auto items-center">
        {/* Strictly constrained left column so desktop copy never touches the right-of-center 3D monolith */}
        <div className="col-span-4 border border-hairline bg-canvas/95 p-5 sm:p-6 md:col-span-6 lg:col-span-5 lg:max-w-lg lg:border-0 lg:bg-transparent lg:p-0">
          <AsciiDecodeText
            as="p"
            text="01 // FRONTEND ENGINEERING & OFFENSIVE SECURITY"
            trigger="mount"
            ready={preloaderDone}
            delayMs={0}
            durationMs={480}
            className="type-micro text-crimson-text"
          />

          <AsciiDecodeText
            as="h1"
            text={SITE_CONFIG.shortName}
            trigger="mount"
            ready={preloaderDone}
            delayMs={60}
            durationMs={720}
            className="type-hero mt-5 text-ink"
          />

          <AsciiDecodeText
            as="p"
            text="INTERFACES BUILT TO MEASURE. SYSTEMS TESTED TO BREAK."
            trigger="mount"
            ready={preloaderDone}
            delayMs={180}
            durationMs={860}
            className="mt-5 font-mono text-sm uppercase tracking-[0.04em] text-ink/90 sm:text-base"
          />

          <AsciiDecodeText
            as="p"
            text={SITE_CONFIG.description}
            trigger="mount"
            ready={preloaderDone}
            delayMs={320}
            durationMs={1050}
            className="type-body mt-5 text-muted"
          />

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Link
              href="/#work"
              onClick={handleWorkClick}
              data-cursor="INSPECT"
              className="type-micro border border-ink bg-ink px-4 py-2.5 text-canvas transition-colors hover:border-crimson hover:bg-crimson hover:text-white"
            >
              [VIEW WORK]
            </Link>
            <Link
              href="/lab"
              data-cursor="OPEN"
              className="type-micro border border-hairline bg-canvas px-4 py-2.5 text-ink transition-colors hover:border-crimson hover:text-crimson-text"
            >
              [SECURITY LAB]
            </Link>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-hairline pt-4">
        <AsciiDecodeText
          as="span"
          text={`${SITE_CONFIG.location} // 01–05 SCROLL ARCHIVE`}
          trigger="mount"
          ready={preloaderDone}
          delayMs={420}
          durationMs={700}
          className="type-micro tabular-nums text-muted"
        />
        <Link
          href="/#profile"
          onClick={(event) => {
            event.preventDefault();
            scrollTo('#profile');
          }}
          data-cursor="SCROLL"
          className="type-micro text-muted transition-colors hover:text-crimson-text"
        >
          [SCROLL ↓]
        </Link>
      </div>
    </section>
  );
}
