/**
 * Studio facts shared across pages. Values come from src/data/studio.json (Keystatic → Studio settings).
 * Leave team fields empty until they are real: empty entries are not shown.
 */

import { studioData } from './studio-data';

/** What happens after someone gets in touch. Used on /contact and in the closing band. */
export const nextSteps: { title: string; text: string }[] = [
  { title: 'We read it', text: 'One of us reads your message. Not a bot, not a sales team.' },
  { title: 'We reply', text: 'By email, with any questions and a few times for a short call.' },
  { title: 'You get a plan', text: 'After the call, a written plan and price, so you can decide calmly.' },
];

export type Principle = { title: string; text: string };

/** The first three appear on the home page; all of them on About. Edited in Keystatic. */
export const principles: Principle[] = studioData.principles;

/** Short availability line for the home page hero. Empty hides it. */
export const availability: string = studioData.availability;

export type TeamMember = {
  name: string;
  role: string;
  bio: string;
  /** Path under /public, e.g. '/team/name.jpg'. */
  photo?: string;
  github?: string;
  linkedin?: string;
  /** Path under /public, e.g. '/resumes/name.pdf'. */
  resume?: string;
};

/** Edited in Keystatic → Studio settings. The About section stays hidden until a name is set. */
export const team: TeamMember[] = studioData.team.map((m) => ({
  name: m.name,
  role: m.role,
  bio: m.bio,
  photo: m.photo || undefined,
  github: m.github || undefined,
  linkedin: m.linkedin || undefined,
  resume: m.resume || undefined,
}));
