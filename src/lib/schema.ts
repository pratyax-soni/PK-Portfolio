/**
 * schema.org structured data. Only real values go in: empty contact fields and unnamed team members are
 * left out, never filled with placeholders.
 */
import { contact, site } from '../config/site';
import { team } from '../config/studio';

type Ld = Record<string, unknown>;

/** JSON for a <script type="application/ld+json">; escapes "<" so content can't close the tag. */
export const ldJson = (data: Ld | Ld[]) => JSON.stringify(data).replace(/</g, '\\u003c');

const abs = (path: string, base: URL | undefined) => new URL(path, base).href;
export const orgId = (base: URL | undefined) => abs('/#organization', base);

/** People with a name set in Studio settings, as schema.org Person. Empty until the founders add theirs. */
export function people(base: URL | undefined): Ld[] {
  return team
    .filter((m) => m.name.trim())
    .map((m) => ({
      '@type': 'Person',
      name: m.name,
      ...(m.role && { jobTitle: m.role }),
      ...(m.photo && { image: abs(m.photo, base) }),
      worksFor: { '@id': orgId(base) },
      ...((m.github || m.linkedin) && { sameAs: [m.github, m.linkedin].filter(Boolean) }),
    }));
}

export function organization(base: URL | undefined, services: string[] = []): Ld {
  const founders = people(base);
  return {
    '@type': 'Organization',
    '@id': orgId(base),
    name: site.name,
    url: abs('/', base),
    logo: abs('/apple-touch-icon.png', base),
    image: abs('/og-default.png', base),
    description: site.description,
    areaServed: [{ '@type': 'Country', name: 'India' }, 'Worldwide'],
    ...(services.length > 0 && { knowsAbout: services }),
    ...(contact.email && { email: contact.email }),
    ...(contact.phone && { telephone: contact.phone }),
    address: {
      '@type': 'PostalAddress',
      ...(contact.location && { addressLocality: contact.location }),
      addressCountry: 'IN',
    },
    ...(founders.length > 0 && { founder: founders }),
  };
}

export function website(base: URL | undefined): Ld {
  return {
    '@type': 'WebSite',
    '@id': abs('/#website', base),
    name: site.name,
    url: abs('/', base),
    inLanguage: 'en-IN',
    publisher: { '@id': orgId(base) },
  };
}

export function service(
  base: URL | undefined,
  s: { name: string; description: string; path: string; serviceType: string },
): Ld {
  return {
    '@type': 'Service',
    name: s.name,
    serviceType: s.serviceType,
    description: s.description,
    url: abs(s.path, base),
    provider: { '@id': orgId(base), '@type': 'Organization', name: site.name },
    areaServed: [{ '@type': 'Country', name: 'India' }, 'Worldwide'],
  };
}

/** Wrap one or more nodes in a single @graph document. */
export const graph = (...nodes: Ld[]): Ld => ({ '@context': 'https://schema.org', '@graph': nodes });
