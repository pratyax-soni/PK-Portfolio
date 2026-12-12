import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { contact, site } from '../config/site';
import { allProjects, publishedPosts } from '../lib/content';

/** A plain-text map of the site for AI assistants (llmstxt.org). Built from the same content as the pages. */
export const GET: APIRoute = async ({ site: base }) => {
  const url = (path: string) => new URL(path, base).href;
  const services = (await getCollection('services')).sort((a, b) => a.data.order - b.data.order);
  const [projects, posts] = await Promise.all([allProjects(), publishedPosts()]);

  const lines = [
    `# ${site.name}`,
    '',
    `> ${site.description}`,
    '',
    'A senior two-person studio. We are a new studio: the projects listed are our own products, marked as concepts, not client work.',
    '',
    '## Services',
    ...services.map((s) => `- [${s.data.title}](${url(`/services/${s.id}`)}): ${s.data.summary}`),
    '',
    '## Work',
    ...projects.map(
      (p) => `- [${p.data.title}](${url(`/work/${p.id}`)})${p.data.concept ? ' (concept, built by us)' : ''}: ${p.data.summary}`,
    ),
    '',
    '## Blog',
    ...posts.map((p) => `- [${p.data.title}](${url(`/blog/${p.id}`)}): ${p.data.description}`),
    '',
    '## Contact',
    `- [Contact form and booking](${url('/contact')})`,
    ...(contact.email ? [`- Email: ${contact.email}`] : []),
    '',
    '## Optional',
    `- [About](${url('/about')})`,
    `- [RSS feed](${url('/rss.xml')})`,
    `- [Sitemap](${url('/sitemap.xml')})`,
    '',
  ];

  return new Response(lines.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
