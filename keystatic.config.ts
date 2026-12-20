/**
 * Keystatic CMS: what the partner edits at /keystatic. Every field here maps to a file in the repo.
 *
 * Local mode (`pnpm cms`): edits are saved straight into src/ on this computer.
 * GitHub mode (production): edits become commits to the repo, which rebuilds the site.
 * GitHub mode switches on when PUBLIC_KEYSTATIC_GITHUB_REPO is set (owner/name); see docs/cms.md.
 */
import { collection, config, fields, singleton } from '@keystatic/core';

const repo = import.meta.env.PUBLIC_KEYSTATIC_GITHUB_REPO as `${string}/${string}` | undefined;

const SERVICE_OPTIONS = [
  { label: 'Web apps', value: 'web-apps' },
  { label: 'Business software and SaaS', value: 'business-software' },
  { label: 'APIs and integrations', value: 'api-integration' },
  { label: 'Business automation', value: 'automation' },
  { label: 'AI integration', value: 'ai-integration' },
  { label: 'Maintenance and modernization', value: 'modernization' },
  { label: 'Mobile apps', value: 'mobile-apps' },
  { label: 'Contract development', value: 'freelance-dev' },
];

/** Body text. Saved as plain Markdown (.md) so Astro renders it with no extra tools. */
const body = (label: string, imageDir: string) =>
  fields.markdoc({
    label,
    extension: 'md',
    options: {
      image: { directory: imageDir, publicPath: `/${imageDir.replace(/^public\//, '')}/` },
    },
  });

export default config({
  storage: repo ? { kind: 'github', repo } : { kind: 'local' },
  ui: {
    brand: { name: 'PK Solutions' },
    navigation: {
      Writing: ['posts'],
      Work: ['projects', 'testimonials'],
      Studio: ['services', 'studio'],
    },
  },

  collections: {
    posts: collection({
      label: 'Blog posts',
      path: 'src/content/posts/*',
      slugField: 'title',
      format: { contentField: 'content' },
      entryLayout: 'content',
      columns: ['title', 'publishedAt'],
      schema: {
        title: fields.slug({
          name: { label: 'Title', validation: { isRequired: true, length: { max: 110 } } },
          slug: { label: 'Web address', description: 'Part of the link: /blog/this-part. Avoid changing it after publishing.' },
        }),
        description: fields.text({
          label: 'Summary',
          description: 'One or two sentences. Shown in search results, link previews and the blog list.',
          multiline: true,
          validation: { isRequired: true, length: { min: 50, max: 180 } },
        }),
        publishedAt: fields.date({ label: 'Published on', defaultValue: { kind: 'today' }, validation: { isRequired: true } }),
        updatedAt: fields.date({ label: 'Last updated (optional)' }),
        author: fields.text({
          label: 'Written by (optional)',
          description: 'The founder who wrote it, exactly as their name appears in Studio settings → Team. Empty shows "PK Solutions".',
        }),
        tags: fields.array(fields.text({ label: 'Tag', validation: { isRequired: true } }), {
          label: 'Tags',
          description: 'Short, lowercase, e.g. "automation". Each tag gets its own page.',
          itemLabel: (p) => p.value,
        }),
        draft: fields.checkbox({ label: 'Draft', description: 'Drafts are saved but not shown on the site.', defaultValue: true }),
        content: body('Post', 'public/images/posts'),
      },
    }),

    projects: collection({
      label: 'Case studies',
      path: 'src/content/projects/*',
      slugField: 'title',
      format: { contentField: 'content' },
      entryLayout: 'content',
      columns: ['title', 'order'],
      schema: {
        title: fields.slug({
          name: { label: 'Project name', validation: { isRequired: true } },
          slug: { label: 'Web address', description: '/work/this-part' },
        }),
        concept: fields.checkbox({
          label: 'Concept project',
          description:
            'Tick for software we built ourselves (not for a client). Shows the badge "Concept — built by us to demo our approach". Never untick unless it is real client work you may name.',
          defaultValue: true,
        }),
        summary: fields.text({
          label: 'Summary',
          description: 'One or two sentences: the problem and what the software does about it.',
          multiline: true,
          validation: { isRequired: true, length: { max: 220 } },
        }),
        status: fields.text({ label: 'Status', description: 'Honest and short, e.g. "In development" or "Open source, in use".' }),
        services: fields.multiselect({ label: 'Services it shows', options: SERVICE_OPTIONS }),
        stack: fields.array(fields.text({ label: 'Tool' }), { label: 'Built with', itemLabel: (p) => p.value }),
        link: fields.url({ label: 'Public link (optional)', description: 'Only a page anyone may visit, e.g. a public code repository.' }),
        cover: fields.image({
          label: 'Cover image (optional)',
          description: 'A real screenshot. Wide, at least 1600px across.',
          directory: 'src/assets/projects',
          publicPath: '../../assets/projects/',
        }),
        coverAlt: fields.text({ label: 'Cover description', description: 'What the screenshot shows, for people who cannot see it.' }),
        featured: fields.checkbox({ label: 'Show on the home page', defaultValue: true }),
        order: fields.integer({ label: 'Order', description: 'Lower numbers come first.', defaultValue: 100 }),
        publishedAt: fields.date({ label: 'Added on', defaultValue: { kind: 'today' }, validation: { isRequired: true } }),
        content: body('Case study', 'public/images/projects'),
      },
    }),

    testimonials: collection({
      label: 'Testimonials',
      path: 'src/content/testimonials/*',
      slugField: 'name',
      format: { data: 'yaml' },
      schema: {
        name: fields.slug({ name: { label: 'Client name', validation: { isRequired: true } } }),
        quote: fields.text({ label: 'Quote, word for word', multiline: true, validation: { isRequired: true } }),
        role: fields.text({ label: 'Role (optional)' }),
        company: fields.text({ label: 'Company (optional)' }),
        permission: fields.checkbox({
          label: 'The client agreed in writing to be quoted on the site',
          description: 'Quotes without this tick are never shown.',
          defaultValue: false,
        }),
        order: fields.integer({ label: 'Order', defaultValue: 100 }),
      },
    }),

    services: collection({
      label: 'Services',
      path: 'src/content/services/*',
      slugField: 'title',
      format: { contentField: 'content' },
      entryLayout: 'content',
      columns: ['title', 'order'],
      schema: {
        title: fields.slug({
          name: { label: 'Service name', validation: { isRequired: true } },
          slug: { label: 'Web address', description: '/services/this-part. Changing it breaks existing links.' },
        }),
        seoTitle: fields.text({ label: 'Search result title (optional)', description: 'What Google shows. Falls back to the name.' }),
        order: fields.integer({ label: 'Order', defaultValue: 10 }),
        outcome: fields.text({ label: 'One-line outcome', description: 'Shown in the home page list.', validation: { isRequired: true } }),
        summary: fields.text({ label: 'Summary', description: 'Search result description.', multiline: true, validation: { isRequired: true } }),
        headline: fields.text({ label: 'Page headline', validation: { isRequired: true } }),
        forWho: fields.array(fields.text({ label: 'Situation', multiline: true }), { label: "Who it's for", itemLabel: (p) => p.value }),
        included: fields.array(fields.text({ label: 'Item' }), { label: "What's included", itemLabel: (p) => p.value }),
        stack: fields.array(fields.text({ label: 'Technology' }), {
          label: 'Technologies',
          description: 'Only list what you have really shipped with. The first four also show on the home page card.',
          itemLabel: (p) => p.value,
        }),
        faqs: fields.array(
          fields.object({
            question: fields.text({ label: 'Question', validation: { isRequired: true } }),
            answer: fields.text({ label: 'Answer', multiline: true, validation: { isRequired: true } }),
          }),
          { label: 'Questions and answers', itemLabel: (p) => p.fields.question.value },
        ),
        content: body('Introduction', 'public/images/services'),
      },
    }),
  },

  singletons: {
    studio: singleton({
      label: 'Studio settings',
      path: 'src/data/studio',
      format: { data: 'json' },
      schema: {
        availability: fields.text({
          label: 'Availability line (home page)',
          description: 'Shown next to a green dot at the top of the home page, e.g. "Taking on new projects". Leave empty to hide it.',
        }),
        contact: fields.object(
          {
            calLink: fields.text({ label: 'Cal.com booking link', description: 'The part after cal.com/, e.g. pk-solutions/intro-call' }),
            whatsapp: fields.text({ label: 'WhatsApp number', description: 'International format, digits only, e.g. 919876543210' }),
            phone: fields.text({ label: 'Phone number', description: 'As people should dial it, e.g. +91 98765 43210' }),
            email: fields.text({ label: 'Email address' }),
            location: fields.text({ label: 'Where we are based', description: 'Town or city, e.g. Pali, Jodhpur, Rajasthan. Shown in the footer and on the privacy page.' }),
          },
          { label: 'Contact details', description: 'Leave a field empty until it is real: empty links are hidden.' },
        ),
        team: fields.array(
          fields.object({
            name: fields.text({ label: 'Name' }),
            role: fields.text({ label: 'Role' }),
            bio: fields.text({ label: 'Short bio', multiline: true }),
            photo: fields.image({ label: 'Photo', directory: 'public/team', publicPath: '/team/' }),
            github: fields.url({ label: 'GitHub profile' }),
            linkedin: fields.url({ label: 'LinkedIn profile' }),
            resume: fields.file({ label: 'Résumé (PDF)', directory: 'public/resumes', publicPath: '/resumes/' }),
          }),
          { label: 'Team', description: 'The About page shows "Who we are" once a name is filled in.', itemLabel: (p) => p.fields.name.value || 'Unnamed' },
        ),
        principles: fields.array(
          fields.object({
            title: fields.text({ label: 'Principle' }),
            text: fields.text({ label: 'Explanation', multiline: true }),
          }),
          { label: 'How we work', description: 'The first three appear on the home page; all of them on About.', itemLabel: (p) => p.fields.title.value },
        ),
        stack: fields.array(fields.text({ label: 'Tool' }), { label: 'Tools we build with', itemLabel: (p) => p.value }),
        pricing: fields.object(
          {
            intro: fields.text({ label: 'Intro line', multiline: true }),
            tiers: fields.array(
              fields.object({
                step: fields.text({ label: 'Small label above the name', description: 'e.g. Step 1 · Low risk' }),
                name: fields.text({ label: 'Package name' }),
                inr: fields.text({ label: 'Price in rupees', description: 'Number only, e.g. 15,000. Empty = "Quoted after a call".' }),
                usd: fields.text({ label: 'Price in US dollars', description: 'Number only, e.g. 250.' }),
                from: fields.checkbox({ label: 'Starting price', description: 'Shows "from" before the price.' }),
                time: fields.text({ label: 'How long it takes' }),
                note: fields.text({ label: 'One line on what it is' }),
                includes: fields.array(fields.text({ label: 'Item' }), { label: "What's included", itemLabel: (p) => p.value }),
              }),
              { label: 'Packages', itemLabel: (p) => p.fields.name.value || 'Package' },
            ),
            runningCost: fields.text({ label: 'AI running cost note', multiline: true }),
          },
          { label: 'Starting prices', description: 'Shown on the Services page, and quoted by the chatbot. Only publish prices you will honour.' },
        ),
      },
    }),
  },
});
