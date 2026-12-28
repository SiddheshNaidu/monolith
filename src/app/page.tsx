import { HomeExperience } from '@/components/home/HomeExperience';
import { getAllLabEntries, getFeaturedProjects } from '@/lib/content';

export default async function HomePage() {
  const [projects, labEntries] = await Promise.all([
    getFeaturedProjects(),
    getAllLabEntries(),
  ]);

  return <HomeExperience projects={projects} labEntries={labEntries} />;
}
