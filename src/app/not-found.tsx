import Link from "next/link";

import { SiteDock } from "@/components/layout/site-dock";
import { SiteFooter } from "@/components/layout/site-footer";
import { Button } from "@/components/ui/button";
import { site } from "@/content";

/**
 * Root not-found boundary: unmatched URLs land here, so it renders the public
 * chrome itself (the root layout only provides html/body).
 */
export default function NotFound() {
  return (
    <>
      <main id="main" className="min-h-[60vh]">
        <div className="container-page flex min-h-[62vh] items-center justify-center py-24">
          <div className="surface-card max-w-lg p-8 text-center">
            <p className="font-mono text-xs tracking-[0.3em] text-fg-subtle">404</p>
            <h1 className="mt-4 text-2xl font-semibold tracking-tight">这一页不在仓库里</h1>
            <p className="mt-3 text-sm leading-relaxed text-fg-muted">
              链接可能已经失效，或者这篇文章被移动、重命名了。内容由 Git 管理，每次改动都会留下痕迹。
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Button asChild>
                <Link href="/">回到首页</Link>
              </Button>
              <Button asChild variant="secondary">
                <Link href="/archive">翻归档</Link>
              </Button>
            </div>
          </div>
        </div>
      </main>
      <SiteFooter />
      <SiteDock nav={site.nav} />
    </>
  );
}
