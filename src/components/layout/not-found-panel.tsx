import Link from '@/components/layout/link';

import { ThemeSync } from '@/components/layout/theme-sync';
import { NotFoundWordmark } from '@/components/layout/not-found-wordmark';
import { Button } from '@/components/ui/button';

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
                <NotFoundWordmark />
                <Button asChild size="lg" className="mt-6">
                    <Link href="/">回到主页</Link>
                </Button>
            </div>
        </>
    );
}
