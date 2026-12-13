/**
 * Every public page, for the sitemap. Error pages (404, 500) are left out on purpose. Add new static pages here;
 * collection pages are added automatically.
 */
import { getCollection } from 'astro:content';
import { allProjects, publishedPosts, tagsInUse } from './content';

const STATIC_PAGES = ['/', '/services', '/about', '/contact', '/work', '/blog', '/privacy', '/terms'];

export async function publicRoutes(): Promise<string[]> {
  const services = await getCollection('services');
  const [projects, posts, tags] = await Promise.all([allProjects(), publishedPosts(), tagsInUse()]);
  return [
    ...STATIC_PAGES,
    ...services.map((s) => `/services/${s.id}`),
    ...projects.map((p) => `/work/${p.id}`),
    ...posts.map((p) => `/blog/${p.id}`),
    ...tags.map((t) => `/blog/tag/${t.slug}`),
  ];
}
