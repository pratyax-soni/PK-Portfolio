# Editing the site (Keystatic)

Everything a non-developer might change lives in the CMS: blog posts, case studies, testimonials, services,
and Studio settings (contact details, team, principles, tools). No code needed.

## On your computer

```powershell
pnpm cms
```

Open http://127.0.0.1:4321/keystatic. Changes are saved straight into the project folder and the site at
http://127.0.0.1:4321 updates by itself. Commit and push the changed files to publish them.

`pnpm cms` runs the site in plain Node instead of Cloudflare's local runtime, because Keystatic's local mode
has to write files and can't inside that runtime. The one thing that doesn't work in this mode is the contact
form (`/api/leads`); use `pnpm dev` to test that.

## What each section does

| Section | Where it shows | Notes |
| --- | --- | --- |
| **Blog posts** | /blog, the home page, RSS, sitemap | New posts start as **Draft**. Untick it to publish. Tags get their own pages. |
| **Case studies** | /work, the home page | Keep **Concept project** ticked for anything that isn't real client work you may name. |
| **Testimonials** | Home page (hidden while empty) | Only real clients, word for word. A quote is shown only when the permission box is ticked. |
| **Services** | /services and each service page | Changing a service's web address breaks links to it. |
| **Studio settings** | Header, footer, contact page, About | Empty contact fields are hidden on the site, never faked. |

Images: case study covers go in `src/assets/projects` (Keystatic puts them there). Use real screenshots only.

## In production (GitHub mode)

On the live site, `/keystatic` saves each change as a commit to the GitHub repository, and Cloudflare rebuilds
the site. Set it up once the repository is on GitHub:

1. **Create a GitHub App.** The easiest way: run `pnpm cms` with `PUBLIC_KEYSTATIC_GITHUB_REPO=owner/name` in
   `.env`, open `/keystatic` and follow Keystatic's "Create GitHub App" button. It creates the app and writes the
   four values below into `.env` for you. (Or create it by hand: GitHub → Settings → Developer settings →
   GitHub Apps; callback URL `https://<your-domain>/api/keystatic/github/oauth/callback`; repository permission
   "Contents: read and write".)
2. **Add the callback for the live address.** In the GitHub App's settings, add
   `https://<your-domain>/api/keystatic/github/oauth/callback` (the `*.workers.dev` address now, the custom domain
   later).
3. **Install the app** on the repository.
4. **Set the values in Cloudflare:**
   - Build variables (they are read when the site is built):
     `PUBLIC_KEYSTATIC_GITHUB_REPO` (owner/name) and `PUBLIC_KEYSTATIC_GITHUB_APP_SLUG`
   - Secrets (`pnpm wrangler secret put NAME`): `KEYSTATIC_GITHUB_CLIENT_ID`, `KEYSTATIC_GITHUB_CLIENT_SECRET`,
     `KEYSTATIC_SECRET` (a long random string)
5. Redeploy, open `https://<your-domain>/keystatic`, sign in with GitHub and make a small test edit.

Only people with write access to the repository can sign in and edit.

## For developers

- Config: `keystatic.config.ts`. Each field maps to a frontmatter key in `src/content/**` or a key in
  `src/data/studio.json`. Keep it in step with `src/content.config.ts` (Astro's schema) and
  `src/config/studio-data.ts`.
- Body text is saved as plain `.md`, so Astro renders it without extra tools.
- Keystatic writes empty optional fields as `null`; the Astro schemas accept that (`nullish()`).
