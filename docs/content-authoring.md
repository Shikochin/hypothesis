# Writing content

Everything on this site comes from files under `content/`. There is no web
editor: you edit MDX in your local editor, preview it locally, and publish with
Git.

## Where files go

| Path                          | Serves          | Notes                                                  |
| ----------------------------- | --------------- | ------------------------------------------------------ |
| `content/posts/*.mdx`         | `/posts/<slug>` | Articles. Slug defaults to the file name.              |
| `content/pages/*.mdx`         | `/<slug>`       | Standalone pages (about, contact, …).                  |
| `content/config/friends.json` | `/friends`      | Friend links: name, description, url, optional avatar. |
| `content/config/site.yaml`    | —               | Title, tagline, nav, author, footer, features.         |
| `public/images/`              | `/images/…`     | Article images, covers, avatars.                       |
| `public/files/`               | `/files/…`      | Downloadable files, videos.                            |

Both `content/posts/` and `content/pages/` are optional: create the directory
when you add your first file. A site with no posts still builds, and the public
pages fall back to their empty states.

## Creating a post

```bash
pnpm new "My post"                 # content/posts/20261210.mdx
pnpm new "文章标题"                 # content/posts/20261210.mdx
pnpm new "My post" --slug custom   # explicit file name
pnpm new "My post" --publish       # draft: false from the start
```

File names default to today's date as `YYYYMMDD`; a second post on the same day
gains a `-2` suffix, and `--slug` picks a name explicitly. The scaffold fills in
the date, a placeholder description and `draft: true`, so an unfinished post
never reaches the production build. Edit the frontmatter and body, then flip
`draft` to `false` (or pass `--publish`) when it is ready. Existing files are
never overwritten: an explicit `--slug` that already exists is rejected.

## Friends page

`content/config/friends.json` is a JSON array; the page lives at `/friends` and
the dock entry is defined in `content/config/site.yaml`.

```json
[
    {
        "name": "Example",
        "description": "A blog about building things.",
        "url": "https://example.com",
        "avatar": "https://example.com/avatar.png"
    }
]
```

`name` and `url` are required, `url` must be `http(s)`, `description` is optional
(≤160 chars) and `avatar` is optional (absolute URL or a path under `/public`).
`desc` is accepted as a short alias for `description`, so the JSON template shown
in the page's application prompt validates as-is (when both are present
`description` wins). Without an avatar the card shows the first character of the
name. Duplicate URLs fail the build.

`/friends` explains the application flow and hosts the same comment section as an
article, stored under the `page:friends` slug — applications can also arrive as
comments there.

## Frontmatter reference (posts)

```yaml
---
title: '文章标题' # required, ≤120 chars
description: '一句话摘要' # required, ≤300 chars, also the meta description
date: '2026-12-10' # required, YYYY-MM-DD, must be a real date
updatedAt: '2026-12-12' # optional
slug: 'custom-slug' # optional, defaults to the file name
tags: [MDX, Writing] # optional, ≤12, used for /tags routes
cover: '/images/cover.webp' # optional, shown on the article page and OG image
coverAlt: '封面描述' # optional, falls back to the title
draft: false # optional, default false
featured: true # optional, default false, surfaces on the home page
author: 'Someone' # optional, defaults to site author
toc: true # optional, default true, show the table of contents
seo: # optional overrides
    title: '…'
    description: '…'
    ogImage: '/images/og.png'
    canonical: 'https://example.com/original-post'
    noIndex: false
    keywords: [mdx, blog]
---
```

Frontmatter is validated with a strict Zod schema: **unknown keys fail the
build**, so a typo like `tag:` instead of `tags:` is reported instead of silently
ignored.

### Pages

`content/pages/*.mdx` uses a smaller schema:

```yaml
---
title: '关于' # required
description: '…' # optional, derived from the body if omitted
slug: 'about' # optional, defaults to the file name
draft: false
hidden: false # keep the page but hide it from navigation
order: 10 # optional ordering hint
updatedAt: '2026-12-01'
seo: { … }
---
```

Page slugs are validated against the route table: `posts`, `tags`, `friends`,
`archive`, `search`, `admin`, `api`, `images`, `icons`, `files`, `feed.xml`,
`sitemap.xml`, `robots.txt`, `login`, `auth` are reserved and cannot be used.

### Slug rules

Lowercase letters, digits and single hyphens (`^[a-z0-9]+(-[a-z0-9]+)*$`).
Duplicate slugs fail the build and the error names both files.

## MDX features

- **GitHub-flavoured Markdown** — tables, strikethrough, task lists, autolinks.
- **Headings** get stable ids automatically; the article page builds its table of
  contents from them and links get a `#` affordance on hover.
- **Code blocks** are highlighted at build time (Shiki, light + dark) and get a
  language label and copy button. Use a language tag: ` ```ts `.
- **Images** — `![alt](/images/thing.webp)` renders figure + caption from the alt
  text. Prefer WebP/AVIF/SVG and always write the alt text.
- **Links** to other posts are checked: `[x](/posts/other-slug)` fails
  `pnpm content:check` if the target does not exist.

## Components

Globally available (no import needed):

```mdx
<Callout type="note|tip|warning|danger" title="可选标题">
    说明文字，可以包含 `代码` 和 [链接](/posts/your-post)。
</Callout>

<Figure src="/images/diagram.svg" alt="架构图" caption="图注可选" />
```

Anything else must be imported, which keeps the dependency graph explicit:

```mdx
import { RatingChart } from '@/components/article/rating-chart';
import { VideoPlayer } from '@/components/article/video-player';

<RatingChart
    title="阅读完成率"
    unit="%"
    data={[
        { label: '首页', value: 42 },
        { label: '文章页', value: 86 },
    ]}
/>

<VideoPlayer
    src="/files/your-video.mp4"
    poster="/images/your-poster.webp"
    caption="图注"
/>
```

You can write your own component anywhere in `src/components/` and import it the
same way. Components used inside articles may be interactive (add `"use client"`),
but keep them small: they are the only JavaScript an article ships.

> MDX in this repository is trusted project code. Never render MDX or JSX
> submitted by readers — annotations and comments are stored as plain text and
> rendered as text.

## Drafts and preview

```bash
INCLUDE_DRAFTS=true pnpm dev        # drafts appear in lists and pages
INCLUDE_DRAFTS=true pnpm build      # drafts included in the build output
```

Without that variable drafts are excluded from the generated index entirely:
they do not render, do not appear in RSS, sitemap or search, and their URLs 404.
This is why a preview deployment can never leak an unpublished article by
accident.

Draft articles show a `草稿` badge in the UI while included.

## Validation

```bash
pnpm content:check
```

Reports: post/page counts, drafts, word count, tag normalisation collisions,
broken internal links, missing media files, oversized descriptions, and covers
without alt text. It exits non-zero on problems that would break the build or
produce a broken link — run it in CI (the included workflow does).

`pnpm dev` also fails loudly in the terminal when a compile error occurs, while
the watcher keeps running so you can fix it and see the page update.

## Publishing

```bash
git add content/posts/my-article.mdx
git commit -m "docs(content): add my article"
git push
```

CI validates, builds and deploys. Nothing else is required — and no commit is
ever made by the tooling itself.
