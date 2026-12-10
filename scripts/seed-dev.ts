#!/usr/bin/env tsx
/**
 * Seed the local D1 database with a realistic community state.
 *
 *   pnpm db:seed        # requires `pnpm db:migrate` to have run at least once
 *
 * Creates three users (one admin), annotations anchored to real sentences of the
 * sample articles, a reply thread, a report and matching activity entries, so the
 * dashboard and the public annotation UI have something to show while developing.
 *
 * Every seeded row uses a `seed_` id prefix and the script clears those rows
 * first, so it is safe to run repeatedly. It only touches the **local** database.
 */
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

import matter from "gray-matter";

import { toPlainText } from "./lib/content";

const DB_BINDING = "DB";
const root = process.cwd();

function sql(statement: string): void {
  execFileSync("pnpm", ["exec", "wrangler", "d1", "execute", DB_BINDING, "--local", "--command", statement], {
    stdio: "pipe",
    cwd: root,
  });
}

function escape(value: string): string {
  return value.replace(/'/g, "''");
}

const now = new Date();
const iso = (minutesAgo: number) => new Date(now.getTime() - minutesAgo * 60_000).toISOString();

type SeedUser = {
  id: string;
  username: string;
  displayName: string;
  role: "user" | "admin";
  status: "active" | "banned";
};

const users: SeedUser[] = [
  { id: "seed_user_admin", username: "hypothesis-admin", displayName: "站点管理员", role: "admin", status: "active" },
  { id: "seed_user_reader", username: "lin-reader", displayName: "林读者", role: "user", status: "active" },
  { id: "seed_user_critic", username: "night-owl", displayName: "夜猫子", role: "user", status: "active" },
  { id: "seed_user_spam", username: "promo-bot", displayName: "Promo Bot", role: "user", status: "banned" },
];

type SeedAnnotation = {
  id: string;
  slug: string;
  file: string;
  authorId: string;
  /** Keyword used to locate a real sentence inside the article body. */
  find: string;
  length: number;
  status: "active" | "hidden" | "orphaned";
  minutesAgo: number;
  comments: Array<{ id: string; authorId: string; content: string; minutesAgo: number; parentId?: string; status?: "active" | "hidden" }>;
};

const annotations: SeedAnnotation[] = [
  {
    id: "seed_ann_1",
    slug: "hello-world",
    file: "content/posts/hello-world.mdx",
    authorId: "seed_user_reader",
    find: "写作工具应该消失在写作过程里",
    length: 14,
    status: "active",
    minutesAgo: 540,
    comments: [
      { id: "seed_c_1", authorId: "seed_user_reader", content: "这句话是我读下来最认同的一处。工具的存在感越低，写作越连贯。", minutesAgo: 540 },
      { id: "seed_c_2", authorId: "seed_user_critic", content: "不过编辑器也有存在感很高的好处，比如即时预览。", minutesAgo: 420, parentId: "seed_c_1" },
      { id: "seed_c_3", authorId: "seed_user_reader", content: "同意，关键还是反馈回路要短。", minutesAgo: 380, parentId: "seed_c_2" },
    ],
  },
  {
    id: "seed_ann_2",
    slug: "hello-world",
    file: "content/posts/hello-world.mdx",
    authorId: "seed_user_critic",
    find: "内容应该存放在你不会为了排版而放弃的工具里",
    length: 20,
    status: "active",
    minutesAgo: 300,
    comments: [
      { id: "seed_c_4", authorId: "seed_user_critic", content: "这句值得做成引用卡片放在首页。", minutesAgo: 300 },
    ],
  },
  {
    id: "seed_ann_3",
    slug: "text-anchoring",
    file: "content/posts/text-anchoring.mdx",
    authorId: "seed_user_reader",
    find: "错误的定位比没有定位更糟糕",
    length: 12,
    status: "active",
    minutesAgo: 180,
    comments: [
      { id: "seed_c_5", authorId: "seed_user_reader", content: "工程上这条原则很少被写下来，但确实是关键。", minutesAgo: 180 },
      { id: "seed_c_6", authorId: "seed_user_admin", content: "所以锚点解析失败时我们宁可标记 orphaned，也不猜位置。", minutesAgo: 150, parentId: "seed_c_5" },
    ],
  },
  {
    id: "seed_ann_4",
    slug: "liquid-glass",
    file: "content/posts/liquid-glass.mdx",
    authorId: "seed_user_critic",
    find: "真正要解决的问题不是",
    length: 8,
    status: "orphaned",
    minutesAgo: 90,
    comments: [
      { id: "seed_c_7", authorId: "seed_user_critic", content: "这条批注的文字在文章改版后找不到了，用来验证 orphaned 状态。", minutesAgo: 90 },
    ],
  },
  {
    id: "seed_ann_5",
    slug: "text-anchoring",
    file: "content/posts/text-anchoring.mdx",
    authorId: "seed_user_spam",
    find: "批注的目标是",
    length: 6,
    status: "hidden",
    minutesAgo: 40,
    comments: [
      { id: "seed_c_8", authorId: "seed_user_spam", content: "这个系统很酷，点这里领取免费额度 → example.invalid", minutesAgo: 40 },
    ],
  },
];

type PostMetaIndex = { posts: Array<{ slug: string; contentHash: string }> };

const manifest = JSON.parse(
  await readFile(path.join(root, "src", "content", "generated", "manifest.json"), "utf8"),
) as PostMetaIndex;

const hashBySlug = new Map(manifest.posts.map((post) => [post.slug, post.contentHash]));

// Clear dependants first: D1 enforces the foreign keys.
for (const table of ["annotation_comments", "annotations", "annotation_reports", "activity_log", "sessions"]) {
  sql(`DELETE FROM ${table} WHERE ${table === "sessions" ? "user_id" : table === "annotations" || table === "annotation_comments" ? "author_id" : table === "annotation_reports" ? "reporter_id" : "actor_id"} LIKE 'seed_%'`);
}

for (const user of users) {
  sql(`DELETE FROM users WHERE id = '${user.id}'`);
  sql(
    `INSERT INTO users (id, provider, provider_user_id, username, display_name, avatar_url, role, status, created_at, updated_at) ` +
      `VALUES ('${user.id}', 'github', '${user.id}', '${escape(user.username)}', '${escape(user.displayName)}', NULL, '${user.role}', '${user.status}', '${iso(10000)}', '${iso(10000)}')`,
  );
}

let seeded = 0;

for (const annotation of annotations) {
  const body = toPlainText(matter(await readFile(path.join(root, annotation.file), "utf8")).content);
  const at = body.indexOf(annotation.find);
  if (at === -1) {
    console.warn(`! skipped ${annotation.id}: "${annotation.find}" not found in ${annotation.file}`);
    continue;
  }

  const start = at;
  const end = Math.min(body.length, at + annotation.length);
  const exact = body.slice(start, end);
  const prefix = body.slice(Math.max(0, start - 40), start);
  const suffix = body.slice(end, Math.min(body.length, end + 40));
  const selector = JSON.stringify({ exact, prefix, suffix, start, end }).replace(/'/g, "''");
  const contentHash = hashBySlug.get(annotation.slug) ?? "unknown";

  sql(`DELETE FROM annotations WHERE id = '${annotation.id}'`);
  sql(
    `INSERT INTO annotations (id, article_slug, article_revision, content_hash, selector, selected_text, start_offset, end_offset, author_id, status, created_at, updated_at) ` +
      `VALUES ('${annotation.id}', '${annotation.slug}', '${contentHash}', '${contentHash}', '${selector}', '${escape(exact)}', ${start}, ${end}, '${annotation.authorId}', '${annotation.status}', '${iso(annotation.minutesAgo)}', '${iso(annotation.minutesAgo)}')`,
  );

  for (const comment of annotation.comments) {
    sql(`DELETE FROM annotation_comments WHERE id = '${comment.id}'`);
    sql(
      `INSERT INTO annotation_comments (id, annotation_id, parent_id, author_id, content, depth, status, created_at, updated_at) ` +
        `VALUES ('${comment.id}', '${annotation.id}', ${comment.parentId ? `'${comment.parentId}'` : "NULL"}, '${comment.authorId}', '${escape(comment.content)}', ${comment.parentId ? 2 : 1}, '${comment.status ?? "active"}', '${iso(comment.minutesAgo)}', '${iso(comment.minutesAgo)}')`,
    );
    sql(
      `INSERT INTO activity_log (id, actor_id, action, target_type, target_id, meta, created_at) VALUES ('${randomUUID()}', '${comment.authorId}', 'comment.created', 'comment', '${comment.id}', NULL, '${iso(comment.minutesAgo)}')`,
    );
  }

  sql(
    `INSERT INTO activity_log (id, actor_id, action, target_type, target_id, meta, created_at) VALUES ('${randomUUID()}', '${annotation.authorId}', 'annotation.created', 'annotation', '${annotation.id}', NULL, '${iso(annotation.minutesAgo)}')`,
  );
  seeded += 1;
}

// One open report against the spam annotation, filed by a reader.
sql(`DELETE FROM annotation_reports WHERE id = 'seed_report_1'`);
sql(
  `INSERT INTO annotation_reports (id, target_type, target_id, reporter_id, reason, detail, status, created_at) ` +
    `VALUES ('seed_report_1', 'annotation', 'seed_ann_5', 'seed_user_reader', 'spam', '评论区出现推广链接。', 'open', '${iso(30)}')`,
);
sql(
  `INSERT INTO activity_log (id, actor_id, action, target_type, target_id, meta, created_at) VALUES ('${randomUUID()}', 'seed_user_reader', 'report.created', 'report', 'seed_report_1', NULL, '${iso(30)}')`,
);

console.log(`✓ seeded ${users.length} users, ${seeded} annotations, 1 report`);
console.log("  sign in as an admin locally by adding one of these logins to ADMIN_GITHUB_LOGINS,");
console.log("  or promote a seeded account: pnpm exec wrangler d1 execute DB --local --command \\");
console.log("    \"UPDATE users SET role = 'admin' WHERE username = 'lin-reader'\"");
