/**
 * What we offer, in four groups. Used by the header menu and the home page.
 * An item with an `href` has its own page; items without one are listed until their page exists
 * (Stage 2 of the rebrand gives every item a page in the services collection).
 */
import type { IconName } from '../components/ui/icons';

export type Offering = { title: string; href?: string; icon: IconName };
export type OfferingGroup = {
  id: 'software' | 'tools' | 'design' | 'ai';
  title: string;
  /** One sentence: what the client gets. */
  blurb: string;
  icon: IconName;
  items: Offering[];
};

export const offeringGroups: OfferingGroup[] = [
  {
    id: 'software',
    title: 'Software',
    blurb: 'Web and mobile apps, and automation that takes repetitive work off your team.',
    icon: 'code',
    items: [
      { title: 'Web apps', href: '/services/web-apps', icon: 'browser' },
      { title: 'Mobile apps', href: '/services/mobile-apps', icon: 'phone' },
      { title: 'Business automation', href: '/services/automation', icon: 'bolt' },
      { title: 'Contract development', href: '/services/freelance-dev', icon: 'briefcase' },
    ],
  },
  {
    id: 'tools',
    title: 'Business tools',
    blurb: 'Billing, customers and stock in one place, set up around the way you already work.',
    icon: 'chart',
    items: [
      { title: 'Bill & invoice generator', icon: 'receipt' },
      { title: 'Customer management & outreach', icon: 'users' },
      { title: 'Product & inventory management', icon: 'box' },
      { title: 'Business trends & marketing insights', icon: 'trend' },
    ],
  },
  {
    id: 'design',
    title: 'Design & cards',
    blurb: 'Portfolios, business cards and invitations that make a good first impression.',
    icon: 'palette',
    items: [
      { title: 'Portfolios', icon: 'user' },
      { title: 'Business cards', icon: 'idcard' },
      { title: 'Wedding & event cards', icon: 'ring' },
      { title: 'Birthday & celebration cards', icon: 'gift' },
      { title: 'Photography', icon: 'camera' },
    ],
  },
  {
    id: 'ai',
    title: 'AI marketing',
    blurb: 'Product images, short videos with AI voice-over and ready-to-post templates, checked by a person.',
    icon: 'sparkle',
    items: [
      { title: 'AI marketing images', icon: 'image' },
      { title: 'Product videos with AI voice-over', icon: 'play' },
      { title: 'Social media templates', icon: 'layout' },
    ],
  },
];
