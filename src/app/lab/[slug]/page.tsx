import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AsciiDecodeText } from '@/components/motion/AsciiDecodeText';
import { mdxComponents } from '@/components/shared/MdxComponents';
import { SITE_CONFIG } from '@/config/site';
import {
  getAllLabEntries,
  getLabEntryBySlug,
  getLabSlugs,
} from '@/lib/content';
import { compileMdxBody } from '@/lib/mdx';

interface LabEntryPageProps {
  readonly params: Promise<{ slug: string }>;
}

export async function generateStaticParams(): Promise<{ slug: string }[]> {
  const slugs = await getLabSlugs();
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: LabEntryPageProps): Promise<Metadata> {
  const { slug } = await params;
  const entry = await getLabEntryBySlug(slug);

  if (!entry) {
    return {
      title: 'Entry Not Found',
      robots: { index: false, follow: false },
    };
  }

  return {
    title: `${entry.title} — Lab`,
    description: entry.summary,
    openGraph: {
      type: 'article',
      url: `${SITE_CONFIG.url}/lab/${entry.slug}`,
      title: `${entry.title} — ${SITE_CONFIG.name}`,
      description: entry.summary,
    },
  };
}

function formatIsoDate(dateStr: string): string {
  const parsed = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    timeZone: 'UTC',
  })
    .format(parsed)
    .toUpperCase();
}

export default async function LabEntryPage({ params }: LabEntryPageProps) {
  const { slug } = await params;
  const [entry, allEntries] = await Promise.all([
    getLabEntryBySlug(slug),
    getAllLabEntries(),
  ]);

  if (!entry) {
    notFound();
  }

  const { Content } = await compileMdxBody(entry.rawBody);

  const currentIdx = allEntries.findIndex((item) => item.slug === entry.slug);
  const prevEntry = currentIdx > 0 ? allEntries[currentIdx - 1] ?? null : null;
  const nextEntry =
    currentIdx >= 0 && currentIdx < allEntries.length - 1
      ? allEntries[currentIdx + 1] ?? null
      : null;

  return (
    <main className="relative z-10 min-h-dvh bg-canvas pt-[calc(var(--header-height)+2rem)] pb-28">
      <article className="swiss-container">
        <div className="mx-auto max-w-[68ch]">
          {/* Top navigation bar */}
          <nav
            aria-label="Lab entry breadcrumb"
            className="flex flex-wrap items-center justify-between gap-4 border-b border-hairline pb-5"
          >
            <Link
              href="/lab"
              data-cursor="BACK"
              className="type-micro inline-flex items-center gap-2 text-muted transition-colors hover:text-ink"
            >
              <span aria-hidden="true">←</span>
              <span>[BACK TO LAB]</span>
            </Link>

            <p className="type-micro tabular-nums text-muted">
              {entry.id} {'//'} {entry.category}
            </p>
          </nav>

          {/* Distraction-free reading header */}
          <header className="border-b border-hairline py-10 sm:py-12">
            <div className="flex flex-wrap items-center gap-3">
              <span className="type-micro tabular-nums text-crimson">
                {entry.id}
              </span>
              <span className="type-micro border border-hairline bg-surface px-2.5 py-1 text-ink">
                {entry.category}
              </span>
              <span className="type-micro tabular-nums text-muted">
                {formatIsoDate(entry.date)}
              </span>
              <span className="type-micro tabular-nums text-muted">
                {entry.readingTimeMinutes} MIN READ
              </span>
              {entry.draft && (
                <span className="type-micro border border-hairline bg-surface px-2 py-1 text-muted">
                  [DRAFT]
                </span>
              )}
            </div>

            <AsciiDecodeText
              as="h1"
              text={entry.title}
              trigger="mount"
              durationMs={750}
              className="mt-6 font-mono text-[clamp(1.625rem,3.4vw,2.5rem)] font-medium uppercase leading-[1.12] tracking-[-0.03em] text-ink"
            />

            <p className="mt-5 font-sans text-base leading-[1.65] text-muted sm:text-[1.0625rem]">
              {entry.summary}
            </p>

            {entry.tags.length > 0 && (
              <div className="mt-6 flex flex-wrap gap-2">
                {entry.tags.map((tag) => (
                  <span
                    key={tag}
                    className="border border-hairline px-2 py-1 font-mono text-[10px] uppercase tracking-[0.08em] text-muted"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </header>

          {/* Static Shiki-highlighted MDX prose */}
          <div className="py-10 [&>h2:first-child]:mt-0 [&>h2:first-child]:border-t-0 [&>h2:first-child]:pt-0">
            <Content components={mdxComponents} />
          </div>

          {/* Prev / Next navigation */}
          {(prevEntry || nextEntry) && (
            <nav
              aria-label="Adjacent lab entries"
              className="mt-8 grid grid-cols-1 gap-px border border-hairline bg-hairline sm:grid-cols-2"
            >
              {prevEntry ? (
                <Link
                  href={`/lab/${prevEntry.slug}`}
                  data-cursor="PREV"
                  className="group bg-canvas p-6 transition-colors hover:bg-surface"
                >
                  <p className="type-micro text-muted">
                    <span aria-hidden="true">←</span> NEWER {'//'} {prevEntry.id}
                  </p>
                  <p className="mt-2.5 font-mono text-sm font-medium uppercase tracking-[-0.01em] text-ink transition-colors group-hover:text-crimson">
                    {prevEntry.title}
                  </p>
                </Link>
              ) : (
                <div className="hidden bg-canvas p-6 sm:block" aria-hidden="true" />
              )}

              {nextEntry ? (
                <Link
                  href={`/lab/${nextEntry.slug}`}
                  data-cursor="NEXT"
                  className="group bg-canvas p-6 text-left transition-colors hover:bg-surface sm:text-right"
                >
                  <p className="type-micro text-muted">
                    {nextEntry.id} {'//'} OLDER <span aria-hidden="true">→</span>
                  </p>
                  <p className="mt-2.5 font-mono text-sm font-medium uppercase tracking-[-0.01em] text-ink transition-colors group-hover:text-crimson">
                    {nextEntry.title}
                  </p>
                </Link>
              ) : (
                <div className="hidden bg-canvas p-6 sm:block" aria-hidden="true" />
              )}
            </nav>
          )}

          {/* Bottom return link */}
          <div className="mt-10 border-t border-hairline pt-6">
            <Link
              href="/lab"
              data-cursor="BACK"
              className="type-micro inline-flex items-center gap-2 text-muted transition-colors hover:text-ink"
            >
              <span aria-hidden="true">←</span>
              <span>[RETURN TO LAB ARCHIVE]</span>
            </Link>
          </div>
        </div>
      </article>
    </main>
  );
}
