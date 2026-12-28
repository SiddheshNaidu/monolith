'use client';

import { AsciiDecodeText } from '@/components/motion/AsciiDecodeText';

export function BridgeBandSection() {
  return (
    <section
      id="bridge"
      data-morph-section="bridge"
      aria-label="Transition from systems to security research"
      className="swiss-container relative flex min-h-[38vh] items-center justify-center border-t border-hairline py-24 sm:py-32"
    >
      <div className="flex w-full flex-wrap items-center justify-between gap-4 border-y border-hairline bg-canvas/95 px-4 py-4 sm:px-6">
        <AsciiDecodeText
          as="span"
          text="SYSTEMS // TRANSITIONING TO SECURITY RESEARCH"
          trigger="inView"
          durationMs={860}
          className="type-micro text-ink"
        />
        <AsciiDecodeText
          as="span"
          text="PACKET ROUTING MATRIX"
          trigger="inView"
          delayMs={140}
          durationMs={640}
          className="type-micro text-muted"
        />
      </div>
    </section>
  );
}
