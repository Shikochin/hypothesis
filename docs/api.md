# API contract

All routes are same-origin JSON endpoints served by the Cloudflare Worker.
Successful responses use `{ "data": ... }`, failures use
`{ "error": { "code", "message", "fields?" } }` (see
`src/features/annotations/types.ts`; article comments use
`src/features/comments/types.ts`).

## Conventions

- **Auth**: an HTTP-only session cookie (`hb_session`, `SameSite=Lax`, `Secure`
  in production). The session lookup happens server-side on every request.
- **CSRF**: every mutating request (`POST`, `PATCH`, `DELETE`) must send
  `X-CSRF-Token` matching the `hb_csrf` cookie. The cookie is readable by
  JavaScript on purpose (double-submit pattern). Missing or mismatched tokens
  return `403 validation_error`.
- **Rate limits**: per user + per action, enforced in D1 (`rate_limits` table).
  Exceeding them returns `429 rate_limited` with a `Retry-After` header.
- **Banned users**: `403 banned`. Reads stay available.
- **Caching**: all API routes are `dynamic = "force-dynamic"` and return
  `Cache-Control: no-store`.

## Response bodies

`data` carries the DTO from `src/features/annotations/types.ts` directly — no
extra envelope:

| Endpoint                                      | `data`                                                                                                              |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `GET /api/auth/session`                       | `{ user: SessionUser \| null, csrfToken: string }`                                                                  |
| `POST /api/annotations`                       | `AnnotationDto` (201)                                                                                               |
| `GET /api/annotations?slug=`                  | `{ annotations: AnnotationDto[], viewer: SessionUser \| null }`                                                     |
| `GET /api/annotations/<id>`                   | `{ annotation: AnnotationDto, comments: AnnotationCommentDto[] }`                                                   |
| `POST /api/annotations/<id>/comments`         | `AnnotationCommentDto` (201)                                                                                        |
| `PATCH /api/annotations/<id>`                 | `AnnotationDto`                                                                                                     |
| `GET /api/posts/<slug>/comments`              | `{ comments: PostCommentDto[] }`                                                                                    |
| `POST /api/posts/<slug>/comments`             | `PostCommentDto` (201)                                                                                              |
| `DELETE /api/posts/<slug>/comments/<id>`      | 204                                                                                                                 |
| `POST /api/posts/<slug>/comments/<id>/like`   | `{ likeCount, likedByMe }`                                                                                          |
| `DELETE /api/posts/<slug>/comments/<id>/like` | `{ likeCount, likedByMe }`                                                                                          |
| `POST /api/comments/<id>/like`                | `{ likeCount, likedByMe }`                                                                                          |
| `DELETE /api/comments/<id>/like`              | `{ likeCount, likedByMe }`                                                                                          |
| `POST /api/uploads`                           | `{ url }` (201), multipart `file`                                                                                   |
| `GET /api/media/<key>`                        | the image bytes (immutable cache)                                                                                   |
| `DELETE` endpoints                            | `204` with an empty body                                                                                            |
| `POST /api/reports`                           | `AnnotationReportDto` (201)                                                                                         |
| `GET /api/admin/stats`                        | `{ annotations: { total, active, hidden, deleted, orphaned, last7Days }, users: {…}, reports: {…}, comments: {…} }` |
| `GET /api/admin/*` list routes                | `{ items: […], page, pageSize, total }`                                                                             |

## Auth

| Method | Path                        | Description                                                                                           |
| ------ | --------------------------- | ----------------------------------------------------------------------------------------------------- |
| `GET`  | `/api/auth/session`         | `{ user: SessionUser \| null, csrfToken: string }` — always 200. Issues the CSRF cookie when missing. |
| `GET`  | `/api/auth/github`          | Starts OAuth. 302 to GitHub. Sets a short-lived `hb_oauth_state` cookie.                              |
| `GET`  | `/api/auth/github/callback` | Validates `state`, exchanges the code, upserts the user, creates a session, 302 back to `returnTo`.   |
| `POST` | `/api/auth/logout`          | Deletes the session row and clears cookies. 204.                                                      |

If `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` are not configured the OAuth
routes return `503` with `code: "server_error"` and the message
`GitHub OAuth is not configured`. The UI shows a disabled state instead of a
broken redirect.

## Annotations

| Method   | Path                                   | Description                                                                                                                                                                                                  |
| -------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET`    | `/api/annotations?slug=<slug>`         | Public list of annotations for an article. `{ annotations, viewer }`. Hidden/orphaned/deleted are included only when the viewer moderates or owns them; `status` is always present so the UI can label them. |
| `POST`   | `/api/annotations`                     | Create an annotation plus its opening comment. Body: `CreateAnnotationInput`. Requires login.                                                                                                                |
| `GET`    | `/api/annotations/<id>`                | `AnnotationThreadDto` with comments ordered oldest first.                                                                                                                                                    |
| `DELETE` | `/api/annotations/<id>`                | Author or admin only: soft-deletes the annotation and its comments. 204.                                                                                                                                     |
| `PATCH`  | `/api/annotations/<id>`                | Admin only. Body `{ status: "active" \| "hidden" }`.                                                                                                                                                         |
| `POST`   | `/api/annotations/<id>/comments`       | Reply. Body `{ content, parentId? }`. Depth limit 3, ≤200 comments per thread.                                                                                                                               |
| `DELETE` | `/api/comments/<id>`                   | Author or admin only. Soft delete, keeps the thread readable.                                                                                                                                                |
| `PATCH`  | `/api/comments/<id>`                   | Admin only. Body `{ status: "active" \| "hidden" }`.                                                                                                                                                         |
| `GET`    | `/api/posts/<slug>/comments`           | Public comment list. Deleted comments stay as placeholders; hidden ones are dropped unless the viewer moderates.                                                                                             |
| `POST`   | `/api/posts/<slug>/comments`           | Body `{ content, parentId? }`. Requires login; 30/hour. Replies nest up to 8 levels; depth always comes from the stored parent. Deleted or hidden parents close the thread.                                  |
| `DELETE` | `/api/posts/<slug>/comments/<id>`      | Author or admin only. Soft delete; an admin also retires the replies. 204.                                                                                                                                   |
| `POST`   | `/api/posts/<slug>/comments/<id>/like` | Requires login; idempotent. Only active comments. 120/hour.                                                                                                                                                  |
| `DELETE` | `/api/posts/<slug>/comments/<id>/like` | Takes the like back; idempotent.                                                                                                                                                                             |
| `POST`   | `/api/comments/<id>/like`              | Like a comment inside an annotation thread. Requires login; idempotent; 120/hour.                                                                                                                            |
| `DELETE` | `/api/comments/<id>/like`              | Takes that like back; idempotent.                                                                                                                                                                            |
| `POST`   | `/api/uploads`                         | One image (`file`, ≤4 MB, PNG/JPEG/WebP/GIF/AVIF). Requires login; 20/hour. Returns `{ url }` for `![alt](url)` in the body.                                                                                 |
| `GET`    | `/api/media/<key>`                     | Serves an uploaded image. Only server-shaped keys are accepted; `Cache-Control: immutable`.                                                                                                                  |

## Reports

| Method  | Path                             | Description                                                                                     |
| ------- | -------------------------------- | ----------------------------------------------------------------------------------------------- |
| `POST`  | `/api/reports`                   | Body `CreateReportInput`. One open report per user per target (`409 conflict`). Requires login. |
| `GET`   | `/api/admin/reports?status=open` | Admin only. `{ reports }`.                                                                      |
| `PATCH` | `/api/admin/reports/<id>`        | Admin only. Body `{ status: "resolved" \| "dismissed" }`.                                       |

## Admin

All admin routes require `role = "admin"`; otherwise `403 forbidden`.

| Method  | Path                                                 | Description                                                          |
| ------- | ---------------------------------------------------- | -------------------------------------------------------------------- |
| `GET`   | `/api/admin/stats`                                   | Counts for the dashboard cards.                                      |
| `GET`   | `/api/admin/annotations?slug=&userId=&status=&page=` | Paginated moderation list.                                           |
| `GET`   | `/api/admin/users?query=&page=`                      | Paginated user list with annotation counts.                          |
| `PATCH` | `/api/admin/users/<id>`                              | Body `{ role?, status? }`. An admin cannot demote or ban themselves. |
| `GET`   | `/api/admin/activity?page=`                          | Recent moderation/community activity.                                |

The admin pages read the same repositories directly in server components; the
API exists for client-side refresh and for the annotation feature.

## Error codes

`unauthorized` (401) · `forbidden` (403) · `not_found` (404) ·
`validation_error` (400/403 for CSRF) · `rate_limited` (429) · `banned` (403) ·
`conflict` (409) · `server_error` (500/503)
