import { SiteDock } from '@/components/layout/site-dock';
import { SiteFooter } from '@/components/layout/site-footer';
import { site } from '@/content';

/**
 * Public site chrome. The community dashboard lives outside this group so it
 * can use its own shell (see `src/app/admin/layout.tsx`).
 */
export default function SiteLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <>
            <main id="main" className="min-h-[60vh]">
                {children}
            </main>
            <SiteFooter />
            <SiteDock nav={site.nav} />
        </>
    );
}
