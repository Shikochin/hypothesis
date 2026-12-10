# Hypothesis

A Git-native personal blog: articles are MDX files in this repository, compiled at
build time, deployed to Cloudflare Workers. Readers can leave **article comments**
(Giscus / GitHub Discussions) and **text annotations** on specific sentences
(own system, Cloudflare D1).

There is deliberately no web article editor and no CMS. Content lives in Git,
editing happens in VS Code, publishing is `git push`.

## Stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router, React 19, TypeScript) |
| Content | MDX 3, compiled at build time into typed ES modules |
| Styling | Tailwind CSS 4 + a custom Liquid Glass material layer |
| UI | shadcn/ui-style components on Radix primitives, Motion for React |
| Runtime | Cloudflare Workers via `@opennextjs/cloudflare` |
| Data | Cloudflare D1 (annotations, users, reports, sessions) |
| Comments | Giscus + GitHub Discussions |
| Tests | Vitest (node + jsdom) with a `node:sqlite` D1 adapter |

## Quick start

```bash
pnpm install
cp .dev.vars.example .dev.vars     # fill in what you have; the blog runs without it
pnpm db:migrate                    # create the local D1 schema
pnpm db:seed                       # optional: sample users, annotations and a report
pnpm dev                           # content watcher + Next dev server on :3000
```

Open <http://localhost:3000>. After seeding the local database, open
<http://localhost:3000/admin> to sign in as the seeded `hypothesis-admin` account.
This development-only shortcut is limited to loopback URLs and issues a regular
session; production always uses GitHub OAuth. Configure the OAuth variables and
`ADMIN_GITHUB_LOGINS` for a real GitHub sign-in. To use another seeded account,
promote it locally:

```bash
pnpm exec wrangler d1 execute DB --local \
  --command "UPDATE users SET role = 'admin' WHERE username = 'lin-reader'"
```

`pnpm dev` runs two processes: `scripts/build-content.ts --watch` compiles
`content/**` into `src/content/generated/`, and `next dev` serves the site. Editing
an `.mdx` file regenerates its module and the page reloads.

## Commands

| Command | What it does |
| --- | --- |
| `pnpm dev` | Content watcher + Next dev server |
| `pnpm build` | Compile content, then `next build` (prerenders every article) |
| `pnpm preview` | Build the Worker bundle and run it locally in workerd |
| `pnpm deploy` | Build and deploy to Cloudflare Workers |
| `pnpm typecheck` | Compile content, then `tsc --noEmit` |
| `pnpm content:check` | Validate frontmatter, slugs, internal links and media references |
| `pnpm content:build` | Regenerate `src/content/generated/` once |
| `pnpm test` | Vitest suites (`tests/**`) |
| `pnpm smoke` | End-to-end API checks against a running server + local D1 |
| `pnpm db:migrate` | Apply D1 migrations to the local database |
| `pnpm db:migrate:remote` | Apply D1 migrations to the deployed database |
| `pnpm assets:build` | Regenerate raster assets (OG image, icons) from their SVG sources |

## Repository layout

```text
content/
  posts/*.mdx            articles (frontmatter + MDX)
  pages/*.mdx            standalone pages (about, …) served at /<slug>
  config/site.yaml       site title, nav, author, features
public/                  images, icons, files — served as-is
src/
  app/
    (site)/              public routes: home, articles, tags, categories, archive, search, pages
    admin/               community dashboard (own layout, no public chrome)
    api/                 route handlers (auth, annotations, reports, admin)
    feed.xml/ sitemap.ts robots.ts
  components/article/    MDX element overrides + article components
  components/layout/     header, footer, theme, navigation
  components/ui/         shadcn-style primitives
  content/               content layer: schema, runtime API, generated index
  features/
    annotations/         text anchoring, highlights, threads
    comments/            Giscus integration
    dashboard/           admin UI pieces
    search/              client search index + tokenizer
  lib/                   formatting, SEO helpers, utilities
  server/                D1 repositories, auth, API plumbing
  styles/                design tokens, glass material, global CSS
scripts/                 content pipeline, content check, asset generation
migrations/              D1 schema migrations
tests/                   vitest suites
docs/                    architecture, content authoring, deployment, API
```

`src/content/generated/` is build output (gitignored). It contains the compiled
MDX modules, the metadata index, the search index and the site config.

## Writing an article

Create `content/posts/my-article.mdx`:

```mdx
---
title: "My article"
description: "One sentence that also becomes the meta description."
date: "2026-12-10"
tags: [MDX, Writing]
categories: [Notes]
---

Body text.

<Callout type="tip" title="Components work too">
Anything imported at the top of the file can be used inline.
</Callout>
```

See [docs/content-authoring.md](docs/content-authoring.md) for the full
frontmatter reference, available components, drafts and preview builds.

## Configuration

`content/config/site.yaml` holds everything content-related (title, tagline,
navigation, author, footer, feature switches). Secrets and deployment-specific
values live in `.dev.vars` locally and in Cloudflare secrets in production:

| Variable | Required | Purpose |
| --- | --- | --- |
| `SITE_URL` | recommended | Canonical origin used by SEO, RSS, sitemap, OAuth redirects |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | for annotations | GitHub OAuth app |
| `SESSION_SECRET` | for annotations | HMAC key (32+ random bytes) for CSRF tokens and OAuth state |
| `ADMIN_GITHUB_LOGINS` | for moderation | Comma separated GitHub logins granted the admin role |
| `NEXT_PUBLIC_GISCUS_*` | for comments | Giscus repository/category ids from <https://giscus.app> |
| `INCLUDE_DRAFTS` | never in production | `true` includes drafts in the build (dev/preview only) |

Nothing in `.dev.vars` is committed. `.dev.vars.example` documents every value.

## Deployment

Cloudflare Workers + D1, built with `@opennextjs/cloudflare` and deployed with
Wrangler. The full walkthrough (creating the D1 database, OAuth app, Giscus,
secrets, CI) is in [docs/deployment.md](docs/deployment.md).

Pushing to `main` deploys production; pull requests upload a preview version.

## Design notes

The visual language is an Apple-inspired "liquid glass": translucent panels,
soft rims, restrained motion. It is applied to navigation, cards and overlays —
**never** to article body text, code blocks or tables, which stay fully opaque
for contrast and reading comfort. Tokens live in `src/styles/themes.css`,
materials in `src/styles/glass.css`, and both light and dark palettes are
first-class.

## Verification

Everything below was executed against this working tree, not just written:

| Check | Command | Result |
| --- | --- | --- |
| Content validation | `pnpm content:check` | 4 posts, 1 draft excluded, 1 page, links and media resolved |
| Types | `pnpm typecheck` | clean (strict, `noUncheckedIndexedAccess`) |
| Unit / integration tests | `pnpm test` | 24 files, 295 tests (content pipeline, search, anchoring, D1 repositories, auth, CSRF, permissions, validation, dashboard logic) |
| Production build | `pnpm build` | 27 prerendered pages (articles, pages, tags, categories); API and dashboard routes render on demand |
| Cloudflare bundle | `opennextjs-cloudflare build` | `.open-next/worker.js` emitted |
| Worker runtime | `pnpm preview` + `pnpm smoke` | 21/21 end-to-end API checks in workerd against real local D1 |

## Project status

Implemented and exercised: content pipeline, blog (home, article, tags,
categories, archive, search, pages, 404), SEO (metadata, Open Graph, JSON-LD,
RSS, sitemap, robots), Giscus integration, annotation system (text anchoring,
CSS Custom Highlight rendering, threads, replies, reports), community dashboard
(moderation, users, reports, activity, settings), D1 schema and migrations,
GitHub OAuth with CSRF and rate limiting, and the test suites listed above.

Not implemented by design: web article editing, Git writes from the browser,
media upload UI, a second comment system. See
[docs/architecture.md](docs/architecture.md) for the rationale.

External configuration still required before the community features are live:
GitHub OAuth credentials, `SESSION_SECRET`, `ADMIN_GITHUB_LOGINS`, a real D1
`database_id`, the Giscus ids, and the production `SITE_URL`. See
[docs/deployment.md](docs/deployment.md).
