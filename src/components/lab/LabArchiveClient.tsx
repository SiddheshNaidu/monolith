'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { AsciiDecodeText } from '@/components/motion/AsciiDecodeText';
import { LAB_CATEGORIES, type LabCategory } from '@/types/content';

export type LabFilterValue = 'ALL' | LabCategory;

export interface LabArchiveItem {
  readonly id: string;
  readonly slug: string;
  readonly category: LabCategory;
  readonly title: string;
  readonly summary: string;
  readonly date: string;
  readonly year: number;
  readonly draft: boolean;
  readonly tags: readonly string[];
  readonly readingTimeMinutes: number;
}

export interface LabArchiveClientProps {
  readonly entries: readonly LabArchiveItem[];
}

const FILTER_OPTIONS: readonly LabFilterValue[] = ['ALL', ...LAB_CATEGORIES];

function padCount(value: number): string {
  return String(value).padStart(2, '0');
}

export function LabArchiveClient({ entries }: LabArchiveClientProps) {
  const [activeFilter, setActiveFilter] = useState<LabFilterValue>('ALL');

  const countsByFilter = useMemo(() => {
    const counts: Record<LabFilterValue, number> = {
      ALL: entries.length,
      SECURITY: 0,
      SYSTEMS: 0,
      GRAPHICS: 0,
      CTF: 0,
    };
    for (const entry of entries) {
      counts[entry.category] += 1;
    }
    return counts;
  }, [entries]);

  const visibleEntries = useMemo(() => {
    if (activeFilter === 'ALL') return entries;
    return entries.filter((entry) => entry.category === activeFilter);
  }, [activeFilter, entries]);

  return (
    <section aria-label="Lab archive entries" className="w-full">
      {/* Hairline category filter strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-y border-hairline py-4">
        <div
          role="group"
          aria-label="Filter lab entries by category"
          className="flex flex-wrap items-center gap-2"
        >
          {FILTER_OPTIONS.map((filter) => {
            const isActive = activeFilter === filter;
            const count = countsByFilter[filter];
            return (
              <button
                key={filter}
                type="button"
                data-cursor="FILTER"
                aria-pressed={isActive}
                onClick={() => setActiveFilter(filter)}
                className={`type-micro flex items-center gap-2 border px-3.5 py-2 transition-colors ${
                  isActive
                    ? 'border-crimson bg-surface text-ink'
                    : 'border-hairline bg-transparent text-muted hover:border-muted hover:text-ink'
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="inline-block h-1.5 w-1.5 bg-crimson"
                  />
                )}
                <span>{filter}</span>
                <span className="tabular-nums text-muted">
                  [{padCount(count)}]
                </span>
              </button>
            );
          })}
        </div>

        <p
          aria-live="polite"
          className="type-micro tabular-nums text-muted"
        >
          SHOWING {padCount(visibleEntries.length)} / {padCount(entries.length)}
        </p>
      </div>

      {/* Desktop tabular column header */}
      <div
        aria-hidden="true"
        className="hidden border-b border-hairline py-3 font-mono text-[11px] uppercase tracking-[0.08em] text-muted md:grid md:grid-cols-12 md:gap-6"
      >
        <span className="col-span-2">ID</span>
        <span className="col-span-2">CATEGORY</span>
        <span className="col-span-6">TITLE</span>
        <span className="col-span-2 text-right">YEAR</span>
      </div>

      {/* Archive rows or empty state */}
      {visibleEntries.length === 0 ? (
        <div className="mt-8 border border-hairline bg-surface p-8 sm:p-12">
          <p className="type-micro text-crimson">
            00 {'//'} EMPTY CATEGORY
          </p>
          <h2 className="mt-3 font-mono text-xl font-medium uppercase tracking-[-0.02em] text-ink">
            No entries filed under {activeFilter} yet.
          </h2>
          <p className="mt-3 max-w-[54ch] font-sans text-sm leading-[1.65] text-muted sm:text-base">
            Writeups are published once verified notes and artifacts are ready for review.
            Select another filter to browse active research notes.
          </p>
          <button
            type="button"
            data-cursor="FILTER"
            onClick={() => setActiveFilter('ALL')}
            className="type-micro mt-6 inline-flex items-center gap-2 border border-hairline bg-canvas px-4 py-2.5 text-ink transition-colors hover:border-crimson hover:text-crimson"
          >
            <span>[RESET TO ALL]</span>
          </button>
        </div>
      ) : (
        <ul className="divide-y divide-hairline border-b border-hairline">
          {visibleEntries.map((entry) => (
            <li key={entry.slug}>
              <Link
                href={`/lab/${entry.slug}`}
                data-cursor="READ"
                className="group grid grid-cols-1 gap-3 py-6 transition-colors hover:bg-surface/80 md:grid-cols-12 md:items-start md:gap-6 md:px-2"
              >
                {/* ID */}
                <div className="flex items-center justify-between md:col-span-2 md:block">
                  <span className="font-mono text-xs tabular-nums uppercase tracking-[0.08em] text-muted transition-colors group-hover:text-ink">
                    {entry.id}
                  </span>
                  <span className="font-mono text-xs tabular-nums text-muted md:hidden">
                    {entry.year}
                  </span>
                </div>

                {/* Category */}
                <div className="md:col-span-2">
                  <span className="inline-block border border-hairline px-2 py-1 font-mono text-xs uppercase tracking-[0.06em] text-muted transition-colors group-hover:border-muted group-hover:text-ink">
                    {entry.category}
                  </span>
                </div>

                {/* Title, Draft badge, Summary, Tags */}
                <div className="md:col-span-6">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="font-mono text-base font-medium uppercase tracking-[-0.02em] text-ink transition-colors group-hover:text-crimson-text sm:text-lg">
                      <AsciiDecodeText
                        text={entry.title}
                        trigger="inView"
                        durationMs={420}
                        replayOnHover
                        hoverDurationMs={180}
                        crimsonLead={false}
                      />
                    </h2>
                    {entry.draft && (
                      <span className="shrink-0 whitespace-nowrap border border-hairline bg-canvas px-1.5 py-0.5 font-mono text-xs uppercase tracking-[0.06em] text-muted">
                        [DRAFT]
                      </span>
                    )}
                  </div>

                  <p className="mt-2 max-w-[60ch] font-sans text-sm leading-[1.6] text-muted sm:text-[0.9375rem]">
                    {entry.summary}
                  </p>

                  {entry.tags.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {entry.tags.map((tag) => (
                        <span
                          key={tag}
                          className="font-mono text-xs uppercase tracking-[0.06em] text-muted"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Year + Reading Time */}
                <div className="flex items-center gap-3 md:col-span-2 md:block md:text-right">
                  <p className="hidden font-mono text-xs tabular-nums text-ink md:block">
                    {entry.year}
                  </p>
                  <p className="font-mono text-xs tabular-nums uppercase tracking-[0.06em] text-muted md:mt-1">
                    {entry.readingTimeMinutes} MIN
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
