'use client';

import Link from 'next/link';
import { useState } from 'react';
import { AsciiDecodeText } from '@/components/motion/AsciiDecodeText';
import { ProjectSchematicPreview } from '@/components/shared/ProjectSchematicPreview';
import type { ProjectEntry } from '@/types/content';

export interface SelectedWorkSectionProps {
  readonly projects: readonly ProjectEntry[];
  readonly activeIndex: number;
  readonly onProjectInspect: (index: number) => void;
}

export function SelectedWorkSection({
  projects,
  activeIndex,
  onProjectInspect,
}: SelectedWorkSectionProps) {
  const [stageHovered, setStageHovered] = useState(false);
  const [schematicPinned, setSchematicPinned] = useState(false);

  const safeIndex =
    activeIndex >= 0 && activeIndex < projects.length ? activeIndex : 0;
  const activeProject = projects[safeIndex] ?? projects[0];
  const revealSchematic = stageHovered || schematicPinned;

  if (!activeProject) {
    return null;
  }

  return (
    <section
      id="work"
      data-morph-section="work"
      aria-label="Selected Work"
      className="swiss-container relative border-t border-hairline py-24 sm:py-32 lg:py-36"
    >
      {/* Section Header */}
      <div className="mb-14 flex flex-wrap items-end justify-between gap-6 border-b border-hairline pb-6 lg:mb-20">
        <div>
          <AsciiDecodeText
            as="p"
            text="03 // SELECTED WORK"
            trigger="inView"
            durationMs={520}
            className="type-micro text-crimson-text"
          />
          <AsciiDecodeText
            as="h2"
            text="SHIPPED SYSTEMS"
            trigger="inView"
            delayMs={80}
            durationMs={800}
            className="type-section mt-3 text-ink"
          />
        </div>

        <AsciiDecodeText
          as="span"
          text={`[${String(projects.length).padStart(2, '0')} CASE STUDIES]`}
          trigger="inView"
          delayMs={140}
          durationMs={580}
          className="type-micro tabular-nums text-muted"
        />
      </div>

      {/* Desktop Split-Screen Sticky Showcase (zero pin-spacer bugs under reduced-motion / Lenis) */}
      <div className="hidden lg:grid lg:grid-cols-12 lg:gap-10">
        {/* Left Scrollable Index */}
        <div className="lg:col-span-5">
          {projects.map((project, index) => {
            const isActive = index === safeIndex;

            return (
              <article
                key={project.slug}
                data-work-index={index}
                data-morph-id={project.morphId}
                onMouseEnter={() => onProjectInspect(index)}
                onFocus={() => onProjectInspect(index)}
                className={`flex min-h-[72vh] flex-col justify-center border-l py-16 pl-8 transition-colors duration-200 ${
                  isActive ? 'border-crimson' : 'border-hairline'
                }`}
              >
                <div className="bg-canvas/95 p-7">
                  <div className="flex items-center justify-between gap-4">
                    <span
                      className={`type-micro tabular-nums ${
                        isActive ? 'text-crimson-text' : 'text-muted'
                      }`}
                    >
                      {project.index} {'//'} {project.year}
                    </span>
                    <span className="type-micro border border-hairline px-2 py-0.5 text-muted">
                      {project.status}
                    </span>
                  </div>

                  <AsciiDecodeText
                    as="h3"
                    text={project.title}
                    trigger="inView"
                    durationMs={700}
                    className="mt-4 font-mono text-2xl font-medium uppercase tracking-[-0.03em] text-ink xl:text-3xl"
                  />

                  <AsciiDecodeText
                    as="p"
                    text={project.subtitle}
                    trigger="inView"
                    delayMs={90}
                    durationMs={760}
                    className="mt-2 font-sans text-sm leading-relaxed text-ink/90"
                  />

                  <AsciiDecodeText
                    as="p"
                    text={project.summary}
                    trigger="inView"
                    delayMs={160}
                    durationMs={960}
                    className="mt-3 font-sans text-sm leading-relaxed text-muted"
                  />

                  {/* Metrics Grid */}
                  <dl className="mt-6 grid grid-cols-1 gap-3 border-t border-hairline pt-4 sm:grid-cols-3">
                    {project.metrics.map((metric) => (
                      <div key={metric.label}>
                        <dt className="type-micro text-muted">
                          {metric.label}
                        </dt>
                        <dd className="mt-1 font-mono text-xs text-ink">
                          {metric.value}
                        </dd>
                      </div>
                    ))}
                  </dl>

                  {/* Stack Tags */}
                  <div className="mt-5 flex flex-wrap gap-2">
                    {project.stack.map((tech) => (
                      <span
                        key={tech}
                        className="border border-hairline bg-surface px-2.5 py-1 font-mono text-xs uppercase tracking-[0.04em] text-muted"
                      >
                        {tech}
                      </span>
                    ))}
                  </div>

                  <div className="mt-7 flex items-center justify-between border-t border-hairline pt-5">
                    <Link
                      href={`/work/${project.slug}`}
                      data-cursor="INSPECT"
                      className="type-micro border border-ink bg-ink px-4 py-2 text-canvas transition-colors hover:border-crimson hover:bg-crimson hover:text-white"
                    >
                      [OPEN CASE STUDY]
                    </Link>
                    <span className="type-micro tabular-nums text-muted">
                      {project.readingTimeMinutes} MIN READ
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        {/* Right Sticky Preview Stage */}
        <div className="lg:col-span-7">
          <div className="lg:sticky lg:top-24">
            <div
              onMouseEnter={() => setStageHovered(true)}
              onMouseLeave={() => setStageHovered(false)}
              className="border border-hairline bg-canvas/20 transition-colors duration-200 hover:border-ink/40"
            >
              {/* Stage Top Chrome Bar */}
              <div className="flex items-center justify-between gap-4 border-b border-hairline bg-canvas px-4 py-2.5">
                <div className="flex items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className="inline-block h-1.5 w-1.5 bg-crimson"
                  />
                  <span className="type-micro text-ink">
                    {activeProject.index} {'//'} {activeProject.title}
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setSchematicPinned((prev) => !prev)}
                    data-cursor="TOGGLE"
                    aria-pressed={schematicPinned}
                    className="type-micro border border-hairline px-2.5 py-1 text-muted transition-colors hover:border-crimson hover:text-ink"
                  >
                    [{schematicPinned ? 'UNPIN SCHEMATIC' : 'PIN SCHEMATIC'}]
                  </button>
                </div>
              </div>

              {/* Translucent ASCII viewport with crisp schematic hover/toggle reveal */}
              <div className="relative aspect-[16/9] w-full overflow-hidden">
                <div
                  aria-hidden={!revealSchematic}
                  className={`absolute inset-0 transition-opacity duration-300 ${
                    revealSchematic ? 'opacity-100' : 'opacity-20'
                  }`}
                >
                  <ProjectSchematicPreview
                    slug={activeProject.slug}
                    title={activeProject.title}
                    morphId={activeProject.morphId}
                    className="h-full w-full border-0"
                  />
                </div>

                {/* Corner reticles framing the live ASCII object */}
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-4 transition-opacity duration-200 ${
                    revealSchematic ? 'opacity-0' : 'opacity-100'
                  }`}
                >
                  <span className="absolute top-0 left-0 h-3 w-3 border-t border-l border-ink/50" />
                  <span className="absolute top-0 right-0 h-3 w-3 border-t border-r border-ink/50" />
                  <span className="absolute bottom-0 left-0 h-3 w-3 border-b border-l border-ink/50" />
                  <span className="absolute bottom-0 right-0 h-3 w-3 border-b border-r border-ink/50" />
                  <span className="absolute bottom-2 left-3 bg-canvas px-2 py-0.5 font-mono text-xs uppercase tracking-[0.06em] text-muted">
                    HOVER STAGE TO REVEAL SCHEMATIC
                  </span>
                </div>
              </div>

              {/* Stage Bottom Metadata Rail */}
              <div className="flex items-center justify-between gap-4 border-t border-hairline bg-canvas px-4 py-3">
                <div className="flex min-w-0 items-center gap-4">
                  <span className="type-micro shrink-0 whitespace-nowrap tabular-nums text-crimson-text">
                    {String(safeIndex + 1).padStart(2, '0')} /{' '}
                    {String(projects.length).padStart(2, '0')}
                  </span>
                  <span className="truncate font-sans text-xs text-muted">
                    {activeProject.subtitle}
                  </span>
                </div>

                <Link
                  href={`/work/${activeProject.slug}`}
                  data-cursor="INSPECT"
                  className="type-micro shrink-0 whitespace-nowrap text-ink transition-colors hover:text-crimson-text"
                >
                  [INSPECT →]
                </Link>
              </div>
            </div>

            {/* Compact project selector tabs below sticky stage */}
            <div className="mt-3 grid grid-cols-3 border border-hairline bg-canvas/85">
              {projects.map((project, index) => {
                const isActive = index === safeIndex;
                return (
                  <button
                    key={project.slug}
                    type="button"
                    onClick={() => onProjectInspect(index)}
                    onMouseEnter={() => onProjectInspect(index)}
                    data-cursor="SELECT"
                    aria-pressed={isActive}
                    className={`flex items-center justify-between px-3 py-2.5 text-left transition-colors ${
                      index > 0 ? 'border-l border-hairline' : ''
                    } ${
                      isActive
                        ? 'bg-surface text-ink'
                        : 'text-muted hover:text-ink'
                    }`}
                  >
                    <span className="type-micro">
                      {project.index} {project.title}
                    </span>
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 ${
                        isActive ? 'bg-crimson' : 'bg-hairline'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Mobile / Tablet Clean Stacked Vertical Cards */}
      <div className="grid grid-cols-1 gap-10 lg:hidden">
        {projects.map((project, index) => (
          <article
            key={project.slug}
            data-work-mobile-index={index}
            className="border border-hairline bg-canvas"
          >
            <ProjectSchematicPreview
              slug={project.slug}
              title={project.title}
              morphId={project.morphId}
              compact
              className="border-x-0 border-t-0"
            />

            <div className="p-5 sm:p-6">
              <div className="flex items-center justify-between gap-4">
                <span className="type-micro tabular-nums text-crimson-text">
                  {project.index} {'//'} {project.year}
                </span>
                <span className="type-micro border border-hairline px-2 py-0.5 text-muted">
                  {project.status}
                </span>
              </div>

              <AsciiDecodeText
                as="h3"
                text={project.title}
                trigger="inView"
                durationMs={680}
                className="mt-3 font-mono text-2xl font-medium uppercase tracking-[-0.03em] text-ink"
              />

              <AsciiDecodeText
                as="p"
                text={project.subtitle}
                trigger="inView"
                delayMs={90}
                durationMs={740}
                className="mt-2 font-sans text-sm leading-relaxed text-ink/90"
              />

              <AsciiDecodeText
                as="p"
                text={project.summary}
                trigger="inView"
                delayMs={150}
                durationMs={940}
                className="mt-3 font-sans text-sm leading-relaxed text-muted"
              />

              <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-hairline pt-4 sm:grid-cols-3">
                {project.metrics.map((metric) => (
                  <div key={metric.label}>
                    <dt className="type-micro text-muted">
                      {metric.label}
                    </dt>
                    <dd className="mt-1 font-mono text-xs text-ink">
                      {metric.value}
                    </dd>
                  </div>
                ))}
              </dl>

              <div className="mt-5 flex flex-wrap gap-2">
                {project.stack.map((tech) => (
                  <span
                    key={tech}
                    className="border border-hairline bg-surface px-2.5 py-1 font-mono text-xs uppercase tracking-[0.04em] text-muted"
                  >
                    {tech}
                  </span>
                ))}
              </div>

              <div className="mt-6 flex items-center justify-between border-t border-hairline pt-4">
                <Link
                  href={`/work/${project.slug}`}
                  data-cursor="INSPECT"
                  className="type-micro border border-ink bg-ink px-4 py-2 text-canvas transition-colors hover:border-crimson hover:bg-crimson hover:text-white"
                >
                  [OPEN CASE STUDY]
                </Link>
                <span className="type-micro tabular-nums text-muted">
                  {project.readingTimeMinutes} MIN
                </span>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
