import { describe, expect, it } from "vitest";

import {
  contentOverview,
  discussionsUrl,
  featureRows,
  giscusStatus,
  KNOWN_D1_MIGRATIONS,
  migrationSummary,
  presenceLabel,
} from "@/features/dashboard/lib/operations";

describe("featureRows", () => {
  it("turns site.features into stable display rows", () => {
    const rows = featureRows({ annotations: true, comments: false });
    expect(rows.map((row) => row.key)).toEqual(["annotations", "comments"]);
    expect(rows.map((row) => row.enabled)).toEqual([true, false]);
    expect(rows[0]?.label).toBe("文内批注");
    expect(rows.every((row) => row.description.length > 0)).toBe(true);
  });
});

describe("migrationSummary", () => {
  it("reports the migrations that ship with the repository", () => {
    const summary = migrationSummary();
    expect(summary.count).toBe(KNOWN_D1_MIGRATIONS.length);
    expect(summary.latest).toBe(KNOWN_D1_MIGRATIONS[KNOWN_D1_MIGRATIONS.length - 1]);
    expect(summary.count).toBeGreaterThanOrEqual(1);
  });
});

describe("giscusStatus / presenceLabel", () => {
  it("summarises configuration presence without exposing ids", () => {
    expect(giscusStatus(true)).toEqual({ configured: true, label: "已配置" });
    expect(giscusStatus(false)).toEqual({ configured: false, label: "未配置" });
    expect(presenceLabel(true)).toBe("已配置");
    expect(presenceLabel(false)).toBe("未配置");
  });
});

describe("discussionsUrl", () => {
  it("builds a Discussions link only for a valid repository slug", () => {
    expect(discussionsUrl("shiko/hypothesis")).toBe(
      "https://github.com/shiko/hypothesis/discussions",
    );
    expect(discussionsUrl("  shiko/hypothesis  ")).toBe(
      "https://github.com/shiko/hypothesis/discussions",
    );
    expect(discussionsUrl("")).toBeNull();
    expect(discussionsUrl(null)).toBeNull();
    expect(discussionsUrl(undefined)).toBeNull();
    expect(discussionsUrl("shiko")).toBeNull();
    expect(discussionsUrl("https://github.com/shiko/hypothesis")).toBeNull();
    expect(discussionsUrl("shiko/hypothesis/extra")).toBeNull();
  });
});

describe("contentOverview", () => {
  it("counts the content index and finds the newest published date", () => {
    const overview = contentOverview({
      publishedPosts: [{ date: "2026-01-02" }, { date: "2026-12-01" }, { date: "2026-05-09" }],
      draftCount: 2,
      pageCount: 1,
      tagCount: 7,
    });
    expect(overview).toEqual({
      published: 3,
      drafts: 2,
      pages: 1,
      tags: 7,
      latestPublished: "2026-12-01",
    });
  });

  it("reports null when nothing is published", () => {
    const overview = contentOverview({
      publishedPosts: [],
      draftCount: 0,
      pageCount: 0,
      tagCount: 0,
    });
    expect(overview.latestPublished).toBeNull();
    expect(overview.published).toBe(0);
  });
});
