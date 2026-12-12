import rss from '@astrojs/rss';
import type { APIRoute } from 'astro';
import { site } from '../config/site';
import { publishedPosts } from '../lib/content';

export const GET: APIRoute = async (context) => {
  const posts = await publishedPosts();
  return rss({
    title: `${site.name} blog`,
    description: 'Plain-English notes on software, apps and automation for small businesses.',
    site: context.site!,
    trailingSlash: false,
    customData: '<language>en-in</language>',
    items: posts.map((p) => ({
      title: p.data.title,
      description: p.data.description,
      pubDate: p.data.publishedAt,
      link: `/blog/${p.id}`,
      categories: p.data.tags,
    })),
  });
};
