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

/**
 * How people reach us. Leave a value empty until it is real: empty links are hidden, never faked.
 * TODO(founder): fill these in (see TODO.md). They move to a Keystatic settings page in Phase 6.
 */
export const contact = {
  /** Cal.com booking link, e.g. 'pk-solutions/intro-call'. */
  calLink: '',
  /** WhatsApp number in international format, digits only, e.g. '919876543210'. */
  whatsapp: '',
  /** Phone number as people should dial it, e.g. '+91 98765 43210'. */
  phone: '',
  email: '',
};

export const whatsappUrl = (message = 'Hi PK Solutions, I would like to talk about a project.') =>
  contact.whatsapp ? `https://wa.me/${contact.whatsapp}?text=${encodeURIComponent(message)}` : '';
/** Contact link; on a service page it preselects that service in the form. */
export const contactHref = (pathname: string) => {
  const slug = pathname.match(/^\/services\/([\w-]+)/)?.[1];
  const query = slug ? `?service=${slug}` : '';
  return `/contact${query}${contact.calLink ? '#book' : ''}`;
};
export const telUrl = () => (contact.phone ? `tel:${contact.phone.replace(/[^\d+]/g, '')}` : '');

/**
 * Tools we build with, shown on the home page and About.
 * TODO(founder): confirm this list matches what you actually use (see TODO.md).
 */
export const stack = [
  'TypeScript',
  'React',
  'Flutter',
  '.NET',
  'Python',
  'PostgreSQL',
  'Astro',
  'Cloudflare',
];
