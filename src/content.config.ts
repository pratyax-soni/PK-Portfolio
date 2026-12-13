/**
 * Content collections. Files live in src/content/<collection>/ and are what Keystatic edits
 * (keystatic.config.ts), so the partner changes content without touching code.
 * Optional fields accept null because Keystatic writes empty fields that way.
 * Markdown entries use .md so Astro renders them without extra integrations.
 */
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const services = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/services' }),
  schema: z.object({
    title: z.string(),
    /** Browser tab / search result title. Falls back to title. */
    seoTitle: z.string().nullish(),
    order: z.number().int(),
    /** One line, plain English, what the client gets. Shown on the home page list. */
    outcome: z.string(),
    /** Meta description and card summary. */
    summary: z.string(),
    /** The service page's H1: the promise, in the client's words. */
    headline: z.string(),
    /** Situations where this service helps. Written as the client would describe them. */
    forWho: z.array(z.string()).default([]),
    included: z.array(z.string()).default([]),
    /** Technologies used for this service. Shown on the service page and (first four) on the home card. */
    stack: z.array(z.string()).nullish().transform((v) => v ?? []),
    faqs: z.array(z.object({ question: z.string(), answer: z.string() })).default([]),
  }),
});

const projects = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/projects' }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      /** True for work we built ourselves to demonstrate our approach. Shows a "Concept" badge. */
      concept: z.boolean(),
      summary: z.string(),
      services: z.array(z.string()).default([]),
      /** Honest one-liner, e.g. "In development". */
      status: z.string().nullish(),
      stack: z.array(z.string()).default([]),
      link: z.url().nullish(),
      cover: image().nullish(),
      coverAlt: z.string().nullish(),
      featured: z.boolean().default(false),
      order: z.number().int().default(100),
      publishedAt: z.coerce.date(),
    }),
});

const posts = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/posts' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    publishedAt: z.coerce.date(),
    updatedAt: z.coerce.date().nullish(),
    /** The founder who wrote it (a name from Studio settings → Team). Empty: the byline is the studio. */
    author: z.string().nullish(),
    tags: z.array(z.string()).default([]),
    draft: z.boolean().default(false),
  }),
});

const testimonials = defineCollection({
  loader: glob({ pattern: '**/*.{yaml,yml,json}', base: './src/content/testimonials' }),
  schema: z.object({
    quote: z.string(),
    name: z.string(),
    role: z.string().nullish(),
    company: z.string().nullish(),
    /** Only real clients who agreed in writing. Entries without it are never shown. Never invent one. */
    permission: z.boolean().default(false),
    order: z.number().int().default(100),
  }),
});

export const collections = { services, projects, posts, testimonials };
