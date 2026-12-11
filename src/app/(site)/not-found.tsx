import { NotFoundPanel } from '@/components/layout/not-found-panel';

/**
 * Not-found boundary for the public site group. The `(site)` layout already
 * provides the main landmark, footer and dock, so this only adds the 404 body.
 */
export default function SiteNotFound() {
    return <NotFoundPanel />;
}
