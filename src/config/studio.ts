/**
 * Studio facts shared across pages. These move to a Keystatic settings page in Phase 6.
 * Leave team fields empty until they are real: empty entries are not shown.
 */

/** What happens after someone gets in touch. Used on /contact and in the closing band. */
export const nextSteps: { title: string; text: string }[] = [
  { title: 'We read it', text: 'One of us reads your message. Not a bot, not a sales team.' },
  { title: 'We reply', text: 'By email, with any questions and a few times for a short call.' },
  { title: 'You get a plan', text: 'After the call, a written plan and price, so you can decide calmly.' },
];

export type Principle = { title: string; text: string };

/** The first three appear on the home page; all of them on About. */
export const principles: Principle[] = [
  {
    title: 'You talk to the builders',
    text: 'No account manager in the middle. The people on your first call are the people writing your software.',
  },
  {
    title: 'Small first, then grow',
    text: "We'd rather put something useful in your hands in weeks than make you wait months for everything at once.",
  },
  {
    title: 'Straight answers',
    text: "If a ready-made tool already does the job, we'll tell you, and save you the money.",
  },
  {
    title: 'Everything in writing',
    text: 'Scope, price and timeline are written down and agreed before we start, so nobody has to remember what was said on a call.',
  },
  {
    title: 'You own what we build',
    text: 'The code, the accounts and the data are yours. If you ever want to work with someone else, you can take everything with you.',
  },
];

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

/** TODO(founder): fill in both people (see TODO.md). The section stays hidden until a name is set. */
export const team: TeamMember[] = [
  { name: '', role: '', bio: '' },
  { name: '', role: '', bio: '' },
];
