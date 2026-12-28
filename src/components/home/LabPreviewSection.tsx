'use client';

import Link from 'next/link';
import { AsciiDecodeText } from '@/components/motion/AsciiDecodeText';
import type { LabEntry } from '@/types/content';

export interface LabPreviewSectionProps {
  readonly entries: readonly LabEntry[];
}

export function LabPreviewSection({ entries }: LabPreviewSectionProps) {
  return (
    <section
      id="lab"
      data-morph-section="lab"
      aria-label="Lab Preview Archive"
      className="swiss-container relative border-t border-hairline py-24 sm:py-32 lg:py-40"
    >
      <div className="mb-12 flex flex-wrap items-end justify-between gap-6">
        <div>
          <AsciiDecodeText
            as="p"
            text="04 // LAB PREVIEW"
            trigger="inView"
            durationMs={520}
            className="type-micro text-crimson-text"
          />
          <AsciiDecodeText
            as="h2"
            text="RESEARCH & FIELD NOTES"
            trigger="inView"
            delayMs={80}
            durationMs={800}
            className="type-section mt-3 text-ink"
          />
        </div>

        <Link
          href="/lab"
          data-cursor="OPEN"
          className="type-micro border border-hairline bg-canvas px-4 py-2.5 text-ink transition-colors hover:border-crimson hover:text-crimson-text"
        >
          [VIEW FULL LAB ARCHIVE]
        </Link>
      </div>

      {/* Tabular Archive */}
      <div className="border border-hairline bg-canvas/95">
        {/* Column Header Row (desktop/tablet) */}
        <div
          aria-hidden="true"
          className="hidden grid-cols-12 gap-4 border-b border-hairline bg-surface px-5 py-3 font-mono text-xs uppercase tracking-[0.08em] text-muted md:grid"
        >
          <span className="col-span-2">ID</span>
          <span className="col-span-2">CATEGORY</span>
          <span className="col-span-6">TITLE</span>
          <span className="col-span-2 text-right">YEAR</span>
        </div>

        {entries.length === 0 ? (
          <div className="px-5 py-10 font-mono text-xs uppercase tracking-[0.06em] text-muted">
            NO LAB ENTRIES PUBLISHED YET.
          </div>
        ) : (
          <ul className="divide-y divide-hairline">
            {entries.map((entry) => (
              <li key={entry.slug}>
                <Link
                  href={`/lab/${entry.slug}`}
                  data-cursor="OPEN"
                  className="group grid grid-cols-1 gap-2 px-5 py-5 transition-colors duration-150 hover:bg-surface md:grid-cols-12 md:items-center md:gap-4"
                >
                  <div className="flex items-center justify-between md:col-span-2">
                    <span className="type-micro tabular-nums text-muted transition-colors group-hover:text-crimson">
                      {entry.id}
                    </span>
                    <span className="type-micro tabular-nums text-muted md:hidden">
                      {entry.year}
                    </span>
                  </div>

                  <div className="md:col-span-2">
                    <AsciiDecodeText
                      as="span"
                      text={entry.category}
                      trigger="inView"
                      durationMs={520}
                      className="type-micro text-ink/75"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 md:col-span-6">
                    <AsciiDecodeText
                      as="span"
                      text={entry.title}
                      trigger="inView"
                      durationMs={620}
                      replayOnHover={true}
                      hoverDurationMs={180}
                      crimsonLead={true}
                      className="font-mono text-sm text-ink transition-colors group-hover:text-ink sm:text-base"
                    />
                    {entry.draft && (
                      <span className="shrink-0 font-mono text-xs uppercase tracking-[0.06em] text-muted">
                        [DRAFT]
                      </span>
                    )}
                  </div>

                  <div className="hidden text-right md:col-span-2 md:block">
                    <span className="type-micro tabular-nums text-muted transition-colors group-hover:text-ink">
                      {entry.year}
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
