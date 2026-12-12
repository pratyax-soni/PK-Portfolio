/**
 * Reads src/data/studio.json, which the partner edits in Keystatic (Studio settings).
 * Checked here so a bad edit fails the build with a clear message instead of breaking a page.
 */
import { z } from 'astro/zod';
import raw from '../data/studio.json';

const text = z.string().nullish().transform((v) => v?.trim() ?? '');

const schema = z.object({
  availability: text,
  contact: z.object({ calLink: text, whatsapp: text, phone: text, email: text }),
  team: z
    .array(
      z.object({
        name: text,
        role: text,
        bio: text,
        photo: text,
        github: text,
        linkedin: text,
        resume: text,
      }),
    )
    .default([]),
  principles: z.array(z.object({ title: z.string(), text: z.string() })).default([]),
  stack: z.array(z.string()).default([]),
});

const parsed = schema.safeParse(raw);
if (!parsed.success) {
  throw new Error(`src/data/studio.json (Studio settings) is not valid: ${parsed.error.message}`);
}

export const studioData = parsed.data;
