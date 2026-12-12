/**
 * Every public page, for the sitemap (and later llms.txt). Add new static pages here;
 * collection pages are added automatically.
 */
import { getCollection } from 'astro:content';

const STATIC_PAGES = ['/', '/services', '/about', '/contact'];

export async function publicRoutes(): Promise<string[]> {
  const services = await getCollection('services');
  return [...STATIC_PAGES, ...services.map((s) => `/services/${s.id}`)];
}
