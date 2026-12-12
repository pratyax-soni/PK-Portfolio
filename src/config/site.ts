// Site-wide constants. Content the partner edits (services, posts, projects) belongs in the CMS, not here.

export const site = {
  name: 'PK Solutions',
  tagline: 'A senior two-person software studio in India.',
  description:
    'PK Solutions is a two-person software studio in India. We build web apps, mobile apps and business automation for small businesses and startups in India and worldwide.',
  locale: 'en_IN',
} as const;

export type NavItem = { number: string; label: string; href: string };

// Numbered section navigation, shared by header and footer.
export const nav: NavItem[] = [
  { number: '01', label: 'Work', href: '/work' },
  { number: '02', label: 'Services', href: '/services' },
  { number: '03', label: 'About', href: '/about' },
];
