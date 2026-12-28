'use client';

import { AsciiDecodeText } from '@/components/motion/AsciiDecodeText';
import { PROFILE_CONTENT } from '@/data/profile';

export function ProfileSection() {
  return (
    <section
      id="profile"
      data-morph-section="profile"
      aria-labelledby="profile-heading"
      className="swiss-container relative border-t border-hairline py-24 sm:py-32 lg:py-44"
    >
      <div className="swiss-grid gap-y-10">
        {/* Left structural rail */}
        <div className="col-span-4 md:col-span-8 lg:col-span-4">
          <div className="border-t border-hairline bg-canvas/95 py-5 pr-4 lg:max-w-xs">
            <p className="type-micro text-crimson-text">
              02 {'//'} PROFILE &amp; CAPABILITIES
            </p>
            <AsciiDecodeText
              as="h2"
              text="SYSTEMS OVERVIEW"
              trigger="inView"
              durationMs={750}
              className="type-section mt-4 text-ink"
            />
            <p className="mt-4 font-mono text-xs uppercase tracking-[0.06em] text-muted">
              DISCIPLINE: INTERFACE {'//'} SYSTEMS {'//'} SECURITY
            </p>
          </div>
        </div>

        {/* Right editorial thesis */}
        <div className="col-span-4 md:col-span-8 lg:col-span-8">
          <div className="border-t border-hairline bg-canvas/95 p-6 sm:p-8 lg:p-10">
            <p
              id="profile-heading"
              className="font-mono text-xl font-medium uppercase leading-snug tracking-[-0.02em] text-ink sm:text-2xl lg:text-[1.75rem]"
            >
              {PROFILE_CONTENT.headline}
            </p>

            <div className="mt-6 space-y-4">
              {PROFILE_CONTENT.paragraphs.map((paragraph, idx) => (
                <p key={idx} className="type-body text-muted">
                  {paragraph}
                </p>
              ))}
            </div>

            <div className="mt-8 border-t border-hairline pt-5">
              <p className="type-micro text-muted">CURRENT FOCUS</p>
              <p className="type-body mt-2 text-ink/90">
                {PROFILE_CONTENT.focusNote}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 3-column hairline capability matrix */}
      <div className="mt-12 grid grid-cols-1 border border-hairline bg-canvas/95 md:grid-cols-3 lg:mt-16">
        {PROFILE_CONTENT.capabilities.map((column, index) => (
          <article
            key={column.index}
            className={`p-6 sm:p-7 ${
              index > 0
                ? 'border-t border-hairline md:border-t-0 md:border-l'
                : ''
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="type-micro tabular-nums text-crimson-text">{column.index}</span>
              <span className="type-micro text-muted">CAPABILITY</span>
            </div>

            <h3 className="mt-4 font-mono text-lg font-medium uppercase tracking-[-0.02em] text-ink">
              {column.title}
            </h3>

            <p className="mt-3 font-sans text-sm leading-relaxed text-muted">
              {column.description}
            </p>

            <ul className="mt-6 space-y-2 border-t border-hairline pt-4">
              {column.items.map((item) => (
                <li
                  key={item}
                  className="flex items-baseline gap-2.5 font-mono text-xs text-ink/85"
                >
                  <span aria-hidden="true" className="text-crimson">
                    /
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </section>
  );
}
