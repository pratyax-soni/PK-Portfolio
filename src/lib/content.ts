/** Shared queries for posts and case studies, so lists, feeds and the sitemap agree. */
import { getCollection, type CollectionEntry } from 'astro:content';

export type Post = CollectionEntry<'posts'>;
export type Project = CollectionEntry<'projects'>;

/** Published posts, newest first. Drafts never leave this function. */
export async function publishedPosts(): Promise<Post[]> {
  return (await getCollection('posts', (p) => !p.data.draft)).sort(
    (a, b) => b.data.publishedAt.valueOf() - a.data.publishedAt.valueOf(),
  );
}

export async function allProjects(): Promise<Project[]> {
  return (await getCollection('projects')).sort(
    (a, b) => a.data.order - b.data.order || b.data.publishedAt.valueOf() - a.data.publishedAt.valueOf(),
  );
}

/** "Small Business" → "small-business". Tag pages live at /blog/tag/<slug>. */
export const tagSlug = (tag: string) =>
  tag
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** Every tag in use, with how many published posts carry it. */
export async function tagsInUse(): Promise<{ tag: string; slug: string; count: number }[]> {
  const counts = new Map<string, { tag: string; count: number }>();
  for (const post of await publishedPosts()) {
    for (const tag of post.data.tags) {
      const slug = tagSlug(tag);
      if (!slug) continue;
      const entry = counts.get(slug) ?? { tag: tag.trim(), count: 0 };
      entry.count += 1;
      counts.set(slug, entry);
    }
  }
  return [...counts.entries()]
    .map(([slug, v]) => ({ slug, ...v }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

/** Rough reading time at 220 words a minute. */
export const readingMinutes = (markdown = '') =>
  Math.max(1, Math.round(markdown.split(/\s+/).filter(Boolean).length / 220));

export const dateFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });

/** Short service names for project tags. Use serviceLabel(): a service missing here still reads as words. */
export const SERVICE_LABELS: Record<string, string> = {
  'web-apps': 'Custom software',
  'business-software': 'Business software',
  'api-integration': 'APIs and integrations',
  automation: 'Business automation',
  'ai-integration': 'AI integration',
  modernization: 'Modernization',
  'mobile-apps': 'Mobile apps',
  'freelance-dev': 'Contract development',
};
export const serviceLabel = (slug: string) =>
  SERVICE_LABELS[slug] ?? slug.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()).replace(/\bai\b/gi, 'AI').replace(/\bapi(s?)\b/gi, 'API$1');

/** Shown in place of a screenshot for Photo Graph, which runs on private photo libraries. */
export const PHOTO_GRAPH_NOTE =
  'No screenshot here on purpose: Photo Graph works on people’s private photo libraries, so we don’t publish its screens.';
