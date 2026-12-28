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
            <AsciiDecodeText
              as="p"
              text="02 // PROFILE & CAPABILITIES"
              trigger="inView"
              durationMs={560}
              className="type-micro text-crimson-text"
            />
            <AsciiDecodeText
              as="h2"
              text="SYSTEMS OVERVIEW"
              trigger="inView"
              delayMs={80}
              durationMs={750}
              className="type-section mt-4 text-ink"
            />
            <AsciiDecodeText
              as="p"
              text="DISCIPLINE: INTERFACE // SYSTEMS // SECURITY"
              trigger="inView"
              delayMs={160}
              durationMs={720}
              className="mt-4 font-mono text-xs uppercase tracking-[0.06em] text-muted"
            />
          </div>
        </div>

        {/* Right editorial thesis */}
        <div className="col-span-4 md:col-span-8 lg:col-span-8">
          <div className="border-t border-hairline bg-canvas/95 p-6 sm:p-8 lg:p-10">
            <AsciiDecodeText
              as="p"
              id="profile-heading"
              text={PROFILE_CONTENT.headline}
              trigger="inView"
              durationMs={950}
              className="font-mono text-xl font-medium uppercase leading-snug tracking-[-0.02em] text-ink sm:text-2xl lg:text-[1.75rem]"
            />

            <div className="mt-6 space-y-4">
              {PROFILE_CONTENT.paragraphs.map((paragraph, idx) => (
                <AsciiDecodeText
                  key={idx}
                  as="p"
                  text={paragraph}
                  trigger="inView"
                  delayMs={120 + idx * 140}
                  durationMs={1100}
                  className="type-body text-muted"
                />
              ))}
            </div>

            <div className="mt-8 border-t border-hairline pt-5">
              <AsciiDecodeText
                as="p"
                text="CURRENT FOCUS"
                trigger="inView"
                durationMs={500}
                className="type-micro text-muted"
              />
              <AsciiDecodeText
                as="p"
                text={PROFILE_CONTENT.focusNote}
                trigger="inView"
                delayMs={100}
                durationMs={950}
                className="type-body mt-2 text-ink/90"
              />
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
              <AsciiDecodeText
                as="span"
                text={column.index}
                trigger="inView"
                delayMs={index * 90}
                durationMs={420}
                className="type-micro tabular-nums text-crimson-text"
              />
              <AsciiDecodeText
                as="span"
                text="CAPABILITY"
                trigger="inView"
                delayMs={index * 90}
                durationMs={480}
                className="type-micro text-muted"
              />
            </div>

            <AsciiDecodeText
              as="h3"
              text={column.title}
              trigger="inView"
              delayMs={index * 100 + 60}
              durationMs={640}
              className="mt-4 font-mono text-lg font-medium uppercase tracking-[-0.02em] text-ink"
            />

            <AsciiDecodeText
              as="p"
              text={column.description}
              trigger="inView"
              delayMs={index * 100 + 120}
              durationMs={900}
              className="mt-3 font-sans text-sm leading-relaxed text-muted"
            />

            <ul className="mt-6 space-y-2 border-t border-hairline pt-4">
              {column.items.map((item, itemIdx) => (
                <li
                  key={item}
                  className="flex items-baseline gap-2.5 font-mono text-xs text-ink/85"
                >
                  <span aria-hidden="true" className="text-crimson">
                    /
                  </span>
                  <AsciiDecodeText
                    as="span"
                    text={item}
                    trigger="inView"
                    delayMs={index * 80 + itemIdx * 55}
                    durationMs={560}
                  />
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </section>
  );
}
