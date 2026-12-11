# Architecture

This document explains how the pieces fit together and, more importantly, why
the boundaries are where they are.

## 1. The shape of the system

```text
            ┌──────────────────────────┐
            │  Local editor (VS Code)  │
            └────────────┬─────────────┘
                         │ MDX + components + config
                         ▼
            ┌──────────────────────────┐
            │  Git repository          │  ← single source of truth for content
            └────────────┬─────────────┘
                         │ git push
                         ▼
   ┌───────────────────────────────────────────────┐
   │ CI: pnpm content:check → build → deploy        │
   └───────────────┬───────────────────────────────┘
                   ▼
   ┌───────────────────────────────────────────────┐
   │ Cloudflare Worker (OpenNext)                   │
   │  ├─ prerendered HTML/RSC for every article     │
   │  ├─ /api/* route handlers (auth, annotations)  │
   │  └─ D1 binding                                 │
   └───────────────────────────────────────────────┘
```

Two data planes, kept separate on purpose:

- **Static plane** — articles, pages, site config. Produced by Git, immutable per
  deployment, no database involved.
- **Dynamic plane** — users, sessions, annotations, comments, reports, activity.
  Small, transactional, needs permissions and rate limits.

## 2. Content pipeline (build time)

`scripts/build-content.ts` is the only place that reads files. It runs before
`next build`, before `next dev` (in watch mode) and before `tsc`.

For every `content/posts/*.mdx` and `content/pages/*.mdx` it:

1. parses frontmatter with `gray-matter` and validates it with Zod
   (`src/content/schema.ts`), rejecting unknown keys so typos fail the build;
2. normalises the slug (file name or explicit), rejects duplicates, URL-unsafe
   names and reserved route names;
3. computes a **content hash** — SHA-256 of the body without frontmatter — used
   as the stable identity of the article's text by the annotation system;
4. renders the body to plain text for excerpts, reading time and the search index;
5. compiles MDX to an ES module with `@mdx-js/mdx` (`outputFormat: "program"`),
   running `remark-gfm`, `rehype-slug`, `rehype-autolink-headings`, Shiki (dual
   light/dark themes, zero client cost) and two small local rehype plugins that
   collect headings and wrap code blocks with a copy-button frame;
6. writes `src/content/generated/posts/<slug>.ts` plus typed indexes
   (`posts.ts`, `pages.ts`), `site.ts`, `portfolio.ts`, `friends.ts` and
   `search-index.json`.

Generated modules carry `// @ts-nocheck`; they are typed through the
`MdxModule` contract instead (`src/content/types.ts`).

`src/content/index.ts` is the runtime API over that index: no `fs`, no glob, no
IO — a Cloudflare Worker only ever reads plain objects.

**Why compile at build time?** MDX needs parsing, transformation and evaluation.
Workers have no `eval`/`new Function`, and even where it works it would burn CPU
on every request for content that changes once per deployment.

## 3. Rendering

- Article routes are statically generated (`generateStaticParams` +
  `dynamicParams = false`). Unknown slugs 404 instead of rendering an empty page.
- Public routes live in the `(site)` route group, whose layout owns the header and
  footer; the dashboard lives outside it and renders its own shell, so the two
  surfaces never share chrome.
- Drafts are excluded by the pipeline itself (unless `INCLUDE_DRAFTS=true`), so
  they are absent from pages, RSS, sitemap and search — not merely hidden in the UI.
- The article body is server-rendered HTML. Interactive article components
  (charts, players) are imported explicitly by the MDX file and are the only
  client islands besides the annotation layer.
- Code blocks are rendered once at build time; a single delegated listener adds
  copy behaviour, so there is no hydration cost per block.

## 4. Comments vs annotations

Two discussion systems with different jobs:

|            | Comments                                                          | Annotation system                  |
| ---------- | ----------------------------------------------------------------- | ---------------------------------- |
| Target     | the whole article                                                 | a specific quoted sentence         |
| Storage    | Cloudflare D1 (`post_comments`)                                   | Cloudflare D1 (`annotations`)      |
| Identity   | site session (GitHub OAuth)                                       | site session (GitHub OAuth)        |
| Shape      | nested replies, 8 levels max (the UI indents the first 4)         | one thread per annotation, depth 3 |
| Publishing | immediate (`status = active`); hide/delete is post-hoc moderation | same                               |
| Moderation | author delete, admin cascade                                      | dashboard + report queue           |

Both surfaces share one identity: signing in once is enough to comment and to
annotate. The article section is rendered by the site (`src/features/comments`)
instead of a third-party iframe, so the design and the empty/loading states are
ours, and no comment data lives outside D1.

Likes follow the same shape in both comment stores: one row per (comment, user)
in `post_comment_likes` / `annotation_comment_likes`, counts derived on read,
unlike simply deletes the row — so a double submit can never inflate a counter.

Comment bodies accept a small Markdown subset (bold/italic/code/strike, links,
quotes, lists, images) rendered as React elements — never as HTML — and images
uploaded from the composer land in R2 behind `/api/media/<key>`. Nothing is held
for review: a comment is published as `active` and can be hidden afterwards from
`/admin/comments`.

## 5. Text anchoring

The hard problem: articles change, character offsets drift.

Each annotation stores a W3C-style `TextQuoteSelector`:

```json
{
    "exact": "selected text",
    "prefix": "text before",
    "suffix": "text after",
    "start": 1200,
    "end": 1258
}
```

plus the article slug and the content hash at creation time. Rendering resolves
the anchor against the _current_ article text in this order:

1. unique exact match → use it;
2. multiple matches → score by prefix/suffix similarity, break ties with offsets;
3. no exact match → fuzzy match, accepted only above a similarity threshold;
4. otherwise → `orphaned`: the discussion is kept, the highlight is not drawn.

Resolution never guesses below the threshold, because a highlight on the wrong
sentence is worse than no highlight.

Highlights use the **CSS Custom Highlight API** (`::highlight(annotation)`), so
no DOM node inside the React-rendered article is wrapped or replaced. Browsers
without it fall back to an absolutely positioned overlay of the same ranges. The
component never mutates the article subtree, which keeps hydration safe.

## 6. Data model (D1)

```text
users ──< sessions
  │
  ├──< annotations ──< annotation_comments (self-referencing parent_id, depth ≤ 3)
  │        │
  │        └──< annotation_reports (target_type = annotation | comment)
  │
  └──< activity_log (moderation trail)
rate_limits (fixed window counters)
```

Constraints that matter:

- soft deletes (`status`), so threads stay readable and moderation is reversible;
- `UNIQUE(target_type, target_id, reporter_id)` — one open report per user per target;
- `UNIQUE(provider, provider_user_id)` — a GitHub account maps to exactly one user;
- session tokens are stored as SHA-256 hashes, never in plaintext;
- reply depth is enforced in the API, not just the UI.

## 7. Auth and permissions

```text
Browser ── GET /api/auth/github ──▶ GitHub OAuth (state cookie, HMAC signed)
        ◀── 302 callback ──────── exchange code ─▶ user profile
                                  upsert user, create session
        ◀── Set-Cookie: hb_session (HttpOnly, SameSite=Lax, Secure)
```

- Session lookup is server-side for every API call; the cookie carries only an
  opaque token.
- Mutations require `X-CSRF-Token` to match the signed `hb_csrf` cookie
  (double-submit), in addition to `SameSite=Lax`.
- Roles: `user` and `admin`. Admin is granted by login allowlist
  (`ADMIN_GITHUB_LOGINS`) and can never be self-assigned through the API.
- Admins cannot ban or demote themselves.
- Banned users keep read access but every mutation returns `403 banned`.
- Rate limits are per user and per action, stored in D1 so they survive isolate
  restarts.

The client never re-derives permissions: every DTO carries `isMine`, `canDelete`,
`canModerate` computed for the current viewer.

## 8. What is intentionally missing

- **No web article editor.** Editing in the browser would mean re-implementing a
  worse version of Git and VS Code.
- **No Git writes from the Worker.** No commits, no GitHub contents API calls.
- **No articles in D1.** The database never holds a second copy of the content.
- **No third comment system.** Article comments and annotations are the only two
  discussion stores; both are D1 tables behind the site's own session.
- **No media manager (v1).** Images live in `public/`; R2 is an option if the
  media volume ever justifies it.

## 9. Failure modes

| Failure                      | Behaviour                                                                       |
| ---------------------------- | ------------------------------------------------------------------------------- |
| Annotation API down          | Article renders fully; the annotation UI shows a quiet retry affordance         |
| Comment API down             | The article renders fully; the comment section shows a quiet retry affordance   |
| Anchor no longer resolvable  | Annotation marked orphaned, shown in the sidebar, never drawn on the wrong text |
| Invalid MDX or frontmatter   | Build fails with the file path and field, nothing is deployed                   |
| Draft accidentally committed | Excluded from the build unless `INCLUDE_DRAFTS=true`                            |
