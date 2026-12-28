import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AsciiDecodeText } from '@/components/motion/AsciiDecodeText';
import { mdxComponents } from '@/components/shared/MdxComponents';
import { WorkPreviewToggle } from '@/components/work/WorkPreviewToggle';
import { SITE_CONFIG } from '@/config/site';
import {
  getAllProjects,
  getFeaturedProjects,
  getProjectBySlug,
  getProjectSlugs,
} from '@/lib/content';
import { compileMdxBody } from '@/lib/mdx';
import type { ProjectEntry } from '@/types/content';

interface WorkPageProps {
  readonly params: Promise<{ slug: string }>;
}

export async function generateStaticParams(): Promise<{ slug: string }[]> {
  const slugs = await getProjectSlugs();
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: WorkPageProps): Promise<Metadata> {
  const { slug } = await params;
  const project = await getProjectBySlug(slug);

  if (!project) {
    return {
      title: 'Project Not Found',
      robots: { index: false, follow: false },
    };
  }

  return {
    title: `${project.title} — Case Study`,
    description: project.summary,
    openGraph: {
      type: 'article',
      url: `${SITE_CONFIG.url}/work/${project.slug}`,
      title: `${project.title} — ${SITE_CONFIG.name}`,
      description: project.summary,
    },
  };
}

function resolveNextProject(
  currentSlug: string,
  featured: readonly ProjectEntry[],
  allProjects: readonly ProjectEntry[],
): ProjectEntry | null {
  const pool = featured.length > 0 ? featured : allProjects;
  if (pool.length <= 1) return null;

  const idx = pool.findIndex((item) => item.slug === currentSlug);
  if (idx === -1) {
    return pool[0] ?? null;
  }
  const nextIndex = (idx + 1) % pool.length;
  return pool[nextIndex] ?? null;
}

export default async function WorkCaseStudyPage({ params }: WorkPageProps) {
  const { slug } = await params;
  const [project, featuredProjects, allProjects] = await Promise.all([
    getProjectBySlug(slug),
    getFeaturedProjects(),
    getAllProjects({ includeStaged: false }),
  ]);

  if (!project) {
    notFound();
  }

  const { Content } = await compileMdxBody(project.rawBody);
  const nextProject = resolveNextProject(project.slug, featuredProjects, allProjects);

  const externalLinks = [
    project.links.repo ? { label: 'REPOSITORY', href: project.links.repo } : null,
    project.links.demo ? { label: 'LIVE DEMO', href: project.links.demo } : null,
    project.links.writeup ? { label: 'WRITEUP', href: project.links.writeup } : null,
  ].filter((item): item is { label: string; href: string } => item !== null);

  return (
    <main className="relative z-10 min-h-dvh pt-[calc(var(--header-height)+2rem)] pb-24">
      <article className="swiss-container">
        {/* Top route breadcrumb bar */}
        <nav
          aria-label="Case study breadcrumb"
          className="flex flex-wrap items-center justify-between gap-4 border-b border-hairline pb-5"
        >
          <Link
            href="/#work"
            data-cursor="BACK"
            className="type-micro inline-flex items-center gap-2 text-muted transition-colors hover:text-ink"
          >
            <span aria-hidden="true">←</span>
            <span>[BACK TO WORK]</span>
          </Link>

          <p className="type-micro tabular-nums text-muted">
            CASE STUDY {'//'} {project.index}
          </p>
        </nav>

        {/* Hero header block */}
        <header className="swiss-grid gap-y-10 border-b border-hairline py-10 sm:py-14">
          <div className="col-span-4 md:col-span-8 lg:col-span-8">
            <div className="flex flex-wrap items-center gap-3">
              <span className="type-micro tabular-nums text-crimson">
                [{project.index}]
              </span>
              <span className="type-micro border border-hairline bg-surface px-2.5 py-1 text-ink">
                {project.status}
              </span>
              <span className="type-micro tabular-nums text-muted">
                {project.year}
              </span>
              <span className="type-micro tabular-nums text-muted">
                {project.readingTimeMinutes} MIN READ
              </span>
            </div>

            <AsciiDecodeText
              as="h1"
              text={project.title}
              trigger="mount"
              durationMs={850}
              className="type-hero mt-5 text-ink"
            />

            <p className="mt-5 max-w-[54ch] font-sans text-lg leading-[1.58] text-muted sm:text-xl">
              {project.subtitle}
            </p>

            {/* Tags */}
            {project.tags.length > 0 && (
              <div className="mt-7 flex flex-wrap gap-2">
                {project.tags.map((tag) => (
                  <span
                    key={tag}
                    className="border border-hairline px-2.5 py-1 font-mono text-xs uppercase tracking-[0.06em] text-muted"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}

            {/* Conditional real external links only */}
            {externalLinks.length > 0 && (
              <div className="mt-7 flex flex-wrap items-center gap-3">
                {externalLinks.map((link) => (
                  <a
                    key={link.label}
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-cursor="OPEN"
                    className="type-micro inline-flex items-center gap-2 border border-hairline bg-surface px-4 py-2.5 text-ink transition-colors hover:border-crimson hover:text-crimson-text"
                  >
                    <span>[{link.label}]</span>
                    <span aria-hidden="true">↗</span>
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* Right structured metadata ledger */}
          <aside className="col-span-4 border-t border-hairline pt-6 md:col-span-8 lg:col-span-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8">
            <dl className="divide-y divide-hairline">
              <div className="py-3.5 first:pt-0">
                <dt className="type-micro text-muted">ROLE</dt>
                <dd className="mt-1.5 font-sans text-sm text-ink sm:text-[0.9375rem]">
                  {project.role}
                </dd>
              </div>
              <div className="py-3.5">
                <dt className="type-micro text-muted">YEAR</dt>
                <dd className="mt-1.5 font-mono text-sm tabular-nums text-ink">
                  {project.year}
                </dd>
              </div>
              <div className="py-3.5">
                <dt className="type-micro text-muted">STATUS</dt>
                <dd className="mt-1.5 font-mono text-xs uppercase tracking-[0.08em] text-ink">
                  {project.status}
                </dd>
              </div>
              <div className="py-3.5 last:pb-0">
                <dt className="type-micro text-muted">STACK</dt>
                <dd className="mt-2 flex flex-wrap gap-1.5">
                  {project.stack.map((tech) => (
                    <span
                      key={tech}
                      className="border border-hairline bg-surface px-2 py-1 font-mono text-xs uppercase tracking-[0.06em] text-ink"
                    >
                      {tech}
                    </span>
                  ))}
                </dd>
              </div>
            </dl>
          </aside>
        </header>

        {/* Interactive [UI / ASCII] preview viewport */}
        <section
          aria-label="Project interactive preview"
          className="border-b border-hairline py-10 sm:py-14"
        >
          <WorkPreviewToggle
            slug={project.slug}
            index={project.index}
            title={project.title}
            morphId={project.morphId}
            placeholderVisual={project.placeholderVisual}
            screenshot={project.screenshot}
            screenshotAlt={project.screenshotAlt}
          />
        </section>

        {/* Metrics grid */}
        {project.metrics.length > 0 && (
          <section
            aria-label="Project key metrics"
            className="border-b border-hairline py-10"
          >
            <div className="grid grid-cols-1 gap-px border border-hairline bg-hairline sm:grid-cols-3">
              {project.metrics.map((metric) => (
                <div
                  key={metric.label}
                  className="bg-canvas px-6 py-6 sm:px-7 sm:py-7"
                >
                  <p className="type-micro text-muted">{metric.label}</p>
                  <p className="mt-2.5 font-mono text-base font-medium tracking-[-0.01em] text-ink sm:text-lg">
                    {metric.value}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Editorial MDX breakdown */}
        <section
          aria-label="Technical breakdown"
          className="swiss-grid gap-y-8 py-12 sm:py-16"
        >
          <aside className="col-span-4 md:col-span-8 lg:col-span-3">
            <div className="lg:sticky lg:top-[calc(var(--header-height)+2rem)]">
              <p className="type-micro text-crimson-text">
                BREAKDOWN {'//'} {project.index}
              </p>
              <p className="mt-3 max-w-[30ch] font-sans text-sm leading-[1.6] text-muted">
                {project.summary}
              </p>

              <div className="mt-6 border-t border-hairline pt-5">
                <p className="type-micro text-muted">ARCHIVE STATUS</p>
                <p className="mt-1 font-mono text-xs uppercase tracking-[0.06em] text-ink">
                  {project.status} {'//'} {project.year}
                </p>
              </div>
            </div>
          </aside>

          <div className="col-span-4 md:col-span-8 lg:col-span-9 [&>h2:first-child]:mt-0 [&>h2:first-child]:border-t-0 [&>h2:first-child]:pt-0">
            <Content components={mdxComponents} />
          </div>
        </section>

        {/* Next Project navigation */}
        {nextProject && (
          <nav
            aria-label="Next case study"
            className="mt-8 border-t border-hairline pt-12"
          >
            <Link
              href={`/work/${nextProject.slug}`}
              data-cursor="NEXT"
              className="group block border border-hairline bg-surface/60 p-7 transition-colors hover:border-crimson hover:bg-surface sm:p-10"
            >
              <div className="flex items-center justify-between gap-4">
                <p className="type-micro tabular-nums text-muted">
                  NEXT PROJECT {'//'} {nextProject.index}
                </p>
                <span
                  aria-hidden="true"
                  className="font-mono text-lg text-muted transition-transform duration-200 group-hover:translate-x-1 group-hover:text-crimson"
                >
                  →
                </span>
              </div>

              <div className="mt-4">
                <AsciiDecodeText
                  as="h2"
                  text={nextProject.title}
                  trigger="inView"
                  durationMs={480}
                  replayOnHover
                  hoverDurationMs={220}
                  className="type-section text-ink transition-colors group-hover:text-crimson"
                />
              </div>

              <p className="mt-3 max-w-[54ch] font-sans text-sm leading-[1.6] text-muted sm:text-base">
                {nextProject.subtitle}
              </p>
            </Link>
          </nav>
        )}
      </article>
    </main>
  );
}
