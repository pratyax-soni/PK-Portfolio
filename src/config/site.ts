import { studioData } from './studio-data';

// Site-wide constants. Content the partner edits (services, posts, projects) belongs in the CMS, not here.

export const site = {
  name: 'PK Solutions',
  tagline: 'Design, software and AI marketing for growing businesses.',
  description:
    'PK Solutions is a small studio in India. We design, build and market for small businesses and startups in India and worldwide: web and mobile apps, business tools, cards and invitations, and AI-made marketing content.',
  locale: 'en_IN',
} as const;

/** A page's path in its one public form: no trailing slash (except "/"), no ".html". */
export const cleanPath = (pathname: string) => pathname.replace(/\.html$/, '').replace(/\/index$/, '/').replace(/(.)\/$/, '$1');

export type NavItem = { label: string; href: string };

// Main navigation, shared by header and footer. Services also opens a menu of the service groups.
export const nav: NavItem[] = [
  { label: 'Services', href: '/services' },
  { label: 'Work', href: '/work' },
  { label: 'Blog', href: '/blog' },
  { label: 'About', href: '/about' },
  { label: 'Contact', href: '/contact' },
];

/**
 * How people reach us. Edited in Keystatic → Studio settings. Empty values are hidden, never faked.
 */
export const contact = studioData.contact;

export const whatsappUrl = (message = 'Hi PK Solutions, I would like to talk about a project.') =>
  contact.whatsapp ? `https://wa.me/${contact.whatsapp}?text=${encodeURIComponent(message)}` : '';
/** Contact link; on a service page it preselects that service in the form. */
export const contactHref = (pathname: string) => {
  const slug = pathname.match(/^\/services\/([\w-]+)/)?.[1];
  const query = slug ? `?service=${slug}` : '';
  return `/contact${query}${contact.calLink ? '#book' : ''}`;
};
export const telUrl = () => (contact.phone ? `tel:${contact.phone.replace(/[^\d+]/g, '')}` : '');

/** Tools we build with, shown on the home page and About. Edited in Keystatic → Studio settings. */
export const stack = studioData.stack;
