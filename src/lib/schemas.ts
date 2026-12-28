import { z } from 'zod';
import { ASCII_MORPH_IDS } from '@/types/ascii';
import { LAB_CATEGORIES, PROJECT_STATUSES } from '@/types/content';

const optionalNonEmptyString = z.string().trim().min(1).optional();

export const projectFrontmatterSchema = z.object({
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be lowercase kebab-case'),
  index: z.string().trim().regex(/^\d{2}$/, 'Index must be two digits (e.g. 01)'),
  title: z.string().trim().min(1).max(60),
  subtitle: z.string().trim().min(1).max(120),
  year: z.number().int().min(2020).max(2100),
  role: z.string().trim().min(1).max(80),
  status: z.enum(PROJECT_STATUSES),
  featured: z.boolean(),
  morphId: z.enum(ASCII_MORPH_IDS),
  tags: z.array(z.string().trim().min(1)).min(1).max(8),
  stack: z.array(z.string().trim().min(1)).min(1).max(16),
  screenshot: optionalNonEmptyString,
  screenshotAlt: optionalNonEmptyString,
  placeholderVisual: z.boolean(),
  summary: z.string().trim().min(1).max(280),
  metrics: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(40),
        value: z.string().trim().min(1).max(40),
      }),
    )
    .max(6),
  links: z.object({
    repo: optionalNonEmptyString,
    demo: optionalNonEmptyString,
    writeup: optionalNonEmptyString,
  }),
});

const isoDateString = z
  .union([z.string(), z.date()])
  .transform((value) =>
    value instanceof Date ? value.toISOString().slice(0, 10) : value.trim(),
  )
  .refine(
    (value) => /^\d{4}-\d{2}-\d{2}$/.test(value),
    'Date must be YYYY-MM-DD',
  );

export const labFrontmatterSchema = z.object({
  id: z.string().trim().regex(/^LAB-\d{2,}$/, 'ID must match LAB-01 format'),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be lowercase kebab-case'),
  category: z.enum(LAB_CATEGORIES),
  title: z.string().trim().min(1).max(100),
  summary: z.string().trim().min(1).max(240),
  date: isoDateString,
  year: z.number().int().min(2020).max(2100),
  draft: z.boolean(),
  tags: z.array(z.string().trim().min(1)).min(1).max(8),
});

export type ValidatedProjectFrontmatter = z.infer<typeof projectFrontmatterSchema>;
export type ValidatedLabFrontmatter = z.infer<typeof labFrontmatterSchema>;
