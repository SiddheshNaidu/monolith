import fs from 'node:fs/promises';
import path from 'node:path';
import matter from 'gray-matter';
import { labFrontmatterSchema, projectFrontmatterSchema } from '@/lib/schemas';
import type { LabEntry, ProjectEntry } from '@/types/content';

const CONTENT_ROOT = path.join(process.cwd(), 'content');
const WORK_DIR = path.join(CONTENT_ROOT, 'work');
const LAB_DIR = path.join(CONTENT_ROOT, 'lab');

function estimateReadingTime(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 220));
}

async function listMdxFiles(dir: string): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  return entries
    .filter(
      (entry) =>
        entry.isFile() &&
        entry.name.endsWith('.mdx') &&
        !entry.name.startsWith('_'),
    )
    .map((entry) => path.join(dir, entry.name))
    .sort();
}

export async function getAllProjects(options?: {
  includeStaged?: boolean;
}): Promise<ProjectEntry[]> {
  const files = await listMdxFiles(WORK_DIR);
  const projects: ProjectEntry[] = [];

  for (const filePath of files) {
    const raw = await fs.readFile(filePath, 'utf8');
    const { data, content } = matter(raw);
    const parsed = projectFrontmatterSchema.safeParse(data);

    if (!parsed.success) {
      throw new Error(
        `Invalid frontmatter in ${path.basename(filePath)}: ${parsed.error.message}`,
      );
    }

    const fm = parsed.data;
    if (!options?.includeStaged && fm.status === 'staged') {
      continue;
    }

    projects.push({
      ...fm,
      readingTimeMinutes: estimateReadingTime(content),
      rawBody: content,
    });
  }

  return projects.sort((a, b) => a.index.localeCompare(b.index));
}

export async function getFeaturedProjects(): Promise<ProjectEntry[]> {
  const all = await getAllProjects({ includeStaged: false });
  return all.filter((project) => project.featured);
}

export async function getProjectBySlug(slug: string): Promise<ProjectEntry | null> {
  const all = await getAllProjects({ includeStaged: false });
  return all.find((project) => project.slug === slug) ?? null;
}

export async function getProjectSlugs(): Promise<string[]> {
  const all = await getAllProjects({ includeStaged: false });
  return all.map((project) => project.slug);
}

export async function getAllLabEntries(): Promise<LabEntry[]> {
  const files = await listMdxFiles(LAB_DIR);
  const entries: LabEntry[] = [];

  for (const filePath of files) {
    const raw = await fs.readFile(filePath, 'utf8');
    const { data, content } = matter(raw);
    const parsed = labFrontmatterSchema.safeParse(data);

    if (!parsed.success) {
      throw new Error(
        `Invalid frontmatter in ${path.basename(filePath)}: ${parsed.error.message}`,
      );
    }

    entries.push({
      ...parsed.data,
      readingTimeMinutes: estimateReadingTime(content),
      rawBody: content,
    });
  }

  return entries.sort((a, b) => b.date.localeCompare(a.date));
}

export async function getLabEntryBySlug(slug: string): Promise<LabEntry | null> {
  const all = await getAllLabEntries();
  return all.find((entry) => entry.slug === slug) ?? null;
}

export async function getLabSlugs(): Promise<string[]> {
  const all = await getAllLabEntries();
  return all.map((entry) => entry.slug);
}
