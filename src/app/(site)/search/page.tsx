import type { Metadata } from "next";

import { PageHeader } from "@/components/layout/page-header";
import { SearchPanel } from "@/features/search/components/search-panel";
import { buildMetadata } from "@/lib/seo";

export const metadata: Metadata = buildMetadata({
  title: "搜索",
  description: "在全部文章中搜索标题、正文、标签与分类。",
  path: "/search",
});

export default function SearchPage() {
  return (
    <div className="container-page max-w-3xl">
      <PageHeader
        eyebrow="Search"
        title="搜索"
        description="索引在构建时生成，搜索完全在浏览器里完成——没有请求，也没有追踪。"
      />
      <SearchPanel />
    </div>
  );
}
