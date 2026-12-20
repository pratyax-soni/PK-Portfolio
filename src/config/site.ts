import { studioData } from './studio-data';

// Site-wide constants. Content the partner edits (services, posts, projects) belongs in the CMS, not here.

export const site = {
  name: 'PK Solutions',
  tagline: 'Software engineering studio in India, working worldwide.',
  description:
    'PK Solutions is a software engineering studio in India. We design and build digital products, business platforms and automation for businesses in India and around the world.',
  locale: 'en_IN',
} as const;

/** A page's path in its one public form: no trailing slash (except "/"), no ".html". */
export const cleanPath = (pathname: string) => pathname.replace(/\.html$/, '').replace(/\/index$/, '/').replace(/(.)\/$/, '$1');

export type NavItem = { label: string; href: string };

// Main navigation, shared by header and footer. The blog is linked from the footer.
export const nav: NavItem[] = [
  { label: 'Work', href: '/work' },
  { label: 'Services', href: '/services' },
  { label: 'About', href: '/about' },
  { label: 'Contact', href: '/contact' },
];

/**
 * How people reach us. Edited in Keystatic → Studio settings. Empty values are hidden, never faked.
 */
export const contact = studioData.contact;
/** e.g. "Pali, Jodhpur, Rajasthan, India", or just "India" until a location is set in Studio settings. */
export const basedIn = contact.location ? `${contact.location}, India` : 'India';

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
