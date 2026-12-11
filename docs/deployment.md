# Deployment

Target: **Cloudflare Workers** (Next.js via `@opennextjs/cloudflare`) + **D1**.
Everything below is a one-time setup, then publishing is `git push`.

Nothing in this document is pre-configured. Values marked `REPLACE` are
placeholders in the repository and must be filled in.

## 0. Prerequisites

- Node.js 22.22+ and pnpm 11
- A Cloudflare account with Workers and D1 enabled
- `pnpm exec wrangler login` (or `CLOUDFLARE_API_TOKEN` in CI)

## 1. Create the D1 database

```bash
pnpm exec wrangler d1 create hypothesis-db
```

Copy the returned `database_id` into `wrangler.jsonc`:

```jsonc
"d1_databases": [
  {
    "binding": "DB",
    "database_name": "hypothesis-db",
    "database_id": "REPLACE_WITH_THE_REAL_UUID",
    "migrations_dir": "migrations"
  }
]
```

Apply the schema locally and remotely:

```bash
pnpm db:migrate          # local (used by `pnpm dev` and `pnpm preview`)
pnpm db:migrate:remote   # the deployed database
```

Local D1 state lives in `.wrangler/state/` (gitignored). Wrangler resolves the database
by the **binding** name (`DB`) in `wrangler.jsonc`, so CLI commands use `DB`, not the
database name.

## 2. GitHub OAuth app (annotation sign-in)

<https://github.com/settings/developers> → _New OAuth App_:

| Field                      | Value                                         |
| -------------------------- | --------------------------------------------- |
| Application name           | Hypothesis                                    |
| Homepage URL               | `https://shikoch.in`                          |
| Authorization callback URL | `https://shikoch.in/api/auth/github/callback` |

For local development create a **second** OAuth app with the callback
`http://localhost:3000/api/auth/github/callback`, or add both URLs to one app.

Then set the secrets:

```bash
# local
# .dev.vars
GITHUB_CLIENT_ID=...
GITHUB_CLIENT_SECRET=...
SESSION_SECRET=$(openssl rand -hex 32)
ADMIN_GITHUB_LOGINS=your-github-login

# production
pnpm exec wrangler secret put GITHUB_CLIENT_ID
pnpm exec wrangler secret put GITHUB_CLIENT_SECRET
pnpm exec wrangler secret put SESSION_SECRET
pnpm exec wrangler secret put ADMIN_GITHUB_LOGINS
```

`ADMIN_GITHUB_LOGINS` is a comma separated allowlist: the listed GitHub accounts
get the `admin` role on login. It is the only way to become an admin.

### GitHub activity (runtime)

The home page's contribution calendar is read by `GET /api/github/activity`:
the Worker queries GitHub with `GITHUB_TOKEN`, the response is cached for an hour
(`s-maxage=3600`) and the browser keeps it in `localStorage` for the same hour,
re-syncing once it expires. Nothing about the calendar is baked into the build,
so contributions and stars appear after the next sync without a redeploy.

Set the token as a **Worker secret** (personal access token with `read:user`):

```bash
pnpm exec wrangler secret put GITHUB_TOKEN
```

Locally it comes from `.dev.vars`. Without it the endpoint answers 503 and the
section hides itself.

## 4. Site URL

`SITE_URL` is the canonical origin: canonical tags, Open Graph URLs, RSS links,
sitemap entries and OAuth `returnTo` redirection all use it.

```jsonc
// wrangler.jsonc → vars
"SITE_URL": "https://shikoch.in"
```

`site.yaml`'s `url` is the fallback when the variable is absent.

## 5. Deploy

```bash
pnpm deploy
```

This runs `opennextjs-cloudflare build` (which runs `pnpm build` → content
compilation + `next build`) and then `wrangler deploy`.

First deployment output gives you the Worker URL
(`https://hypothesis.<subdomain>.workers.dev`). Add the custom domain in the
Cloudflare dashboard (Workers → your Worker → Settings → Domains & Routes), or
with `wrangler deploy --routes`.

### Local production preview

```bash
pnpm preview   # builds the Worker bundle and serves it in workerd
```

`pnpm preview` exercises the real Worker runtime, including D1 bindings, and is
the closest local approximation of production. `pnpm dev` runs Next's dev server
with bindings proxied through Wrangler.

## 6. CI/CD

Three workflows are included:

| Workflow                        | Trigger                       | Purpose                                                            |
| ------------------------------- | ----------------------------- | ------------------------------------------------------------------ |
| `.github/workflows/ci.yml`      | push to `main`, pull requests | `content:check`, `typecheck`, `test`, `build`, Worker bundle build |
| `.github/workflows/deploy.yml`  | push to `main`, manual        | apply D1 migrations, then deploy                                   |
| `.github/workflows/preview.yml` | pull requests                 | upload a preview version aliased `pr-<number>`                     |

Configure in the GitHub repository:

**Secrets**

| Secret                                                  | Value                                                                     |
| ------------------------------------------------------- | ------------------------------------------------------------------------- |
| `CLOUDFLARE_API_TOKEN`                                  | API token with _Workers Scripts:Edit_, _D1:Edit_, _Account Settings:Read_ |
| `CLOUDFLARE_ACCOUNT_ID`                                 | your Cloudflare account id                                                |
| `OAUTH_GITHUB_CLIENT_ID` / `OAUTH_GITHUB_CLIENT_SECRET` | the OAuth app from step 2                                                 |
| `SESSION_SECRET`                                        | 32+ random bytes                                                          |

The Worker also needs `GITHUB_TOKEN` (a PAT with `read:user`) as a **secret** for
`/api/github/activity`; it is not used at build time.

**Variables**

| Variable              | Value                         |
| --------------------- | ----------------------------- |
| `SITE_URL`            | canonical origin              |
| `ADMIN_GITHUB_LOGINS` | comma separated GitHub logins |

If you prefer Cloudflare's own Git integration, the build command is
`pnpm deploy` and the output directory is `.open-next`; the same secrets have to
be set in the Cloudflare dashboard instead.

## 7. Operations

**Rollback** — Cloudflare keeps previous versions:

```bash
pnpm exec wrangler rollback
```

**Logs**

```bash
pnpm exec wrangler tail
```

Observability is enabled in `wrangler.jsonc` (`"observability": { "enabled": true }`).

**Backups** — the article content is in Git; the community data is in D1:

```bash
pnpm exec wrangler d1 export DB --remote --output backup.sql
```

**Schema changes** — add a new file to `migrations/` (`0002_...sql`); migrations
are applied by `deploy.yml` before each deploy. Never edit an applied migration.

## 8. Troubleshooting

| Symptom                            | Cause                                                                             |
| ---------------------------------- | --------------------------------------------------------------------------------- |
| `D1 binding 'DB' is not available` | binding missing in `wrangler.jsonc`, or migrations not applied locally            |
| OAuth redirects back with an error | callback URL mismatch between GitHub app and `SITE_URL`                           |
| Comments never appear              | migrations not applied: `post_comments` is missing, so the API returns 500        |
| 500 on `/admin`                    | not logged in as an admin (`ADMIN_GITHUB_LOGINS`)                                 |
| Drafts visible in production       | `INCLUDE_DRAFTS=true` leaked into the build environment; remove it                |
| Annotations render as orphaned     | article body changed since the annotation was written; the text no longer matches |
