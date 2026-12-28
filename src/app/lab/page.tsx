import type { Metadata } from 'next';
import Link from 'next/link';
import {
  LabArchiveClient,
  type LabArchiveItem,
} from '@/components/lab/LabArchiveClient';
import { AsciiDecodeText } from '@/components/motion/AsciiDecodeText';
import { SITE_CONFIG } from '@/config/site';
import { getAllLabEntries } from '@/lib/content';

export const metadata: Metadata = {
  title: 'Lab',
  description:
    'Technical writeups, graphics experiments, systems notes, and offensive security research logs.',
  openGraph: {
    type: 'website',
    url: `${SITE_CONFIG.url}/lab`,
    title: `Lab — ${SITE_CONFIG.name}`,
    description:
      'Technical writeups, graphics experiments, systems notes, and offensive security research logs.',
  },
};

export default async function LabArchivePage() {
  const rawEntries = await getAllLabEntries();

  // Strip raw MDX bodies before crossing the Server → Client serialization boundary
  const archiveItems: readonly LabArchiveItem[] = rawEntries.map((entry) => ({
    id: entry.id,
    slug: entry.slug,
    category: entry.category,
    title: entry.title,
    summary: entry.summary,
    date: entry.date,
    year: entry.year,
    draft: entry.draft,
    tags: entry.tags,
    readingTimeMinutes: entry.readingTimeMinutes,
  }));

  return (
    <main className="relative z-10 min-h-dvh pt-[calc(var(--header-height)+2rem)] pb-24">
      <div className="swiss-container">
        {/* Top breadcrumb */}
        <nav
          aria-label="Lab archive breadcrumb"
          className="flex flex-wrap items-center justify-between gap-4 border-b border-hairline pb-5"
        >
          <Link
            href="/"
            data-cursor="HOME"
            className="type-micro inline-flex items-center gap-2 text-muted transition-colors hover:text-ink"
          >
            <span aria-hidden="true">←</span>
            <span>[HOME]</span>
          </Link>

          <p className="type-micro tabular-nums text-muted">
            LAB {'//'} {String(archiveItems.length).padStart(2, '0')} ENTRIES
          </p>
        </nav>

        {/* Archive header */}
        <header className="swiss-grid gap-y-6 py-12 sm:py-16">
          <div className="col-span-4 md:col-span-8 lg:col-span-8">
            <p className="type-micro text-crimson">
              INDEX {'//'} RESEARCH &amp; NOTES
            </p>
            <AsciiDecodeText
              as="h1"
              text="Lab Archive"
              trigger="mount"
              durationMs={800}
              className="type-hero mt-4 text-ink"
            />
          </div>

          <div className="col-span-4 flex flex-col justify-end md:col-span-8 lg:col-span-4">
            <p className="max-w-[44ch] font-sans text-sm leading-[1.65] text-muted sm:text-base">
              Working notes across shader graphics, systems design, and web security
              research. Entries marked <span className="font-mono text-xs text-ink">[DRAFT]</span>{' '}
              are active technical outlines.
            </p>
          </div>
        </header>

        {/* Interactive filtered ledger */}
        <LabArchiveClient entries={archiveItems} />
      </div>
    </main>
  );
}
