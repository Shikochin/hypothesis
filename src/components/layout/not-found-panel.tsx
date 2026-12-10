import Link from "next/link";

import { ThemeSync } from "@/components/layout/theme-sync";
import WarpText from "@/components/portfolio/warp-text";
import { Button } from "@/components/ui/button";

/**
 * The 404 body shared by the root boundary (unmatched URLs) and the site-group
 * boundary (`notFound()` from a public page, which already has the site chrome).
 *
 * `ThemeSync` applies the stored theme after hydration because Next's
 * not-found shell can render without the root layout's `<head>` script,
 * especially in development.
 */
export function NotFoundPanel() {
  return (
    <>
      <ThemeSync />
      <div className="container-page flex min-h-[62vh] max-w-[64rem] flex-col items-center justify-center py-24">
        <WarpText
          text="404 Not Found"
          className="h-[clamp(8rem,20vw,15rem)] w-full"
          fontSize="clamp(3rem, 10vw, 9rem)"
          fontWeight={800}
          letterSpacing="-0.05em"
          intro={false}
        />
        <Button asChild size="lg" className="mt-6">
          <Link href="/">回到主页</Link>
        </Button>
      </div>
    </>
  );
}
