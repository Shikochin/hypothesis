import { NotFoundPanel } from '@/components/layout/not-found-panel';
import { SiteDock } from '@/components/layout/site-dock';
import { SiteFooter } from '@/components/layout/site-footer';
import { site } from '@/content';

/**
 * Root not-found boundary: unmatched URLs land here, so it renders the public
 * chrome itself (the root layout only provides html/body).
 */
export default function NotFound() {
    return (
        <>
            <main id="main" className="min-h-[62vh]">
                <NotFoundPanel />
            </main>
            <SiteFooter />
            <SiteDock nav={site.nav} />
        </>
    );
}
