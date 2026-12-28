import type { AsciiMorphId } from '@/types/ascii';

export const LAB_CATEGORIES = ['SECURITY', 'SYSTEMS', 'GRAPHICS', 'CTF'] as const;

export type LabCategory = (typeof LAB_CATEGORIES)[number];

export const PROJECT_STATUSES = ['shipped', 'active', 'research', 'staged'] as const;

export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export interface ProjectMetric {
  readonly label: string;
  readonly value: string;
}

export interface ProjectLinks {
  readonly repo?: string | undefined;
  readonly demo?: string | undefined;
  readonly writeup?: string | undefined;
}

export interface ProjectFrontmatter {
  readonly slug: string;
  readonly index: string;
  readonly title: string;
  readonly subtitle: string;
  readonly year: number;
  readonly role: string;
  readonly status: ProjectStatus;
  readonly featured: boolean;
  readonly morphId: AsciiMorphId;
  readonly tags: readonly string[];
  readonly stack: readonly string[];
  readonly screenshot?: string | undefined;
  readonly screenshotAlt?: string | undefined;
  readonly placeholderVisual: boolean;
  readonly summary: string;
  readonly metrics: readonly ProjectMetric[];
  readonly links: ProjectLinks;
}

export interface ProjectEntry extends ProjectFrontmatter {
  readonly readingTimeMinutes: number;
  readonly rawBody: string;
}

export interface LabFrontmatter {
  readonly id: string;
  readonly slug: string;
  readonly category: LabCategory;
  readonly title: string;
  readonly summary: string;
  readonly date: string;
  readonly year: number;
  readonly draft: boolean;
  readonly tags: readonly string[];
}

export interface LabEntry extends LabFrontmatter {
  readonly readingTimeMinutes: number;
  readonly rawBody: string;
}

export interface CapabilityColumn {
  readonly index: string;
  readonly title: string;
  readonly description: string;
  readonly items: readonly string[];
}

export interface ProfileContent {
  readonly headline: string;
  readonly paragraphs: readonly string[];
  readonly focusNote: string;
  readonly capabilities: readonly CapabilityColumn[];
}

export interface SiteConfig {
  readonly name: string;
  readonly shortName: string;
  readonly wordmark: string;
  readonly role: string;
  readonly location: string;
  readonly timezone: string;
  readonly url: string;
  readonly email: string;
  readonly emailIsPlaceholder: boolean;
  readonly social: {
    readonly github: string;
    readonly linkedin: string;
    readonly linkedinIsPlaceholder: boolean;
  };
  readonly description: string;
}
