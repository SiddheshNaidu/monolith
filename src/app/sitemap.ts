import type { MetadataRoute } from 'next';
import { SITE_CONFIG } from '@/config/site';
import { getAllLabEntries, getAllProjects } from '@/lib/content';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = SITE_CONFIG.url.replace(/\/+$/, '');
  const [projects, labEntries] = await Promise.all([
    getAllProjects({ includeStaged: false }),
    getAllLabEntries(),
  ]);

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${baseUrl}/`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 1,
    },
    {
      url: `${baseUrl}/lab`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.8,
    },
  ];

  const workRoutes: MetadataRoute.Sitemap = projects.map((project) => ({
    url: `${baseUrl}/work/${project.slug}`,
    lastModified: new Date(`${project.year}-01-01T00:00:00Z`),
    changeFrequency: 'monthly',
    priority: 0.9,
  }));

  const labRoutes: MetadataRoute.Sitemap = labEntries.map((entry) => {
    const parsed = new Date(`${entry.date}T00:00:00Z`);
    return {
      url: `${baseUrl}/lab/${entry.slug}`,
      lastModified: Number.isNaN(parsed.getTime()) ? new Date() : parsed,
      changeFrequency: 'monthly',
      priority: 0.7,
    };
  });

  return [...staticRoutes, ...workRoutes, ...labRoutes];
}
