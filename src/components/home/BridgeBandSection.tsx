'use client';

export function BridgeBandSection() {
  return (
    <section
      id="bridge"
      data-morph-section="bridge"
      aria-label="Transition from systems to security research"
      className="swiss-container relative flex min-h-[38vh] items-center justify-center border-t border-hairline py-24 sm:py-32"
    >
      <div className="flex w-full flex-wrap items-center justify-between gap-4 border-y border-hairline bg-canvas/95 px-4 py-4 sm:px-6">
        <span className="type-micro text-ink">
          SYSTEMS {'//'} TRANSITIONING TO SECURITY RESEARCH
        </span>
        <span className="type-micro text-muted">
          PACKET ROUTING MATRIX
        </span>
      </div>
    </section>
  );
}
