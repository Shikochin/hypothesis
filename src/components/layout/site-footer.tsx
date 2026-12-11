import { FooterWordmark } from '@/components/layout/footer-wordmark';
import { site } from '@/content';

export function SiteFooter() {
    const year = new Date().getFullYear();
    const since = site.footer.since ?? year;
    const range = since === year ? `${year}` : `${since}–${year}`;

    return (
        <footer>
            {/* The footer surface starts just above the wordmark, not at the end of the content. */}
            <div className="h-36 sm:h-40" aria-hidden="true" />

            <div className="border-t border-line bg-surface-muted pb-28">
                <div className="container-page">
                    {/* The box is sized so the wordmark keeps its width-driven size with little slack above it. */}
                    <section className="pb-4">
                        <FooterWordmark title={site.title} />
                    </section>

                    {/* `--border` equals `--surface-muted` in dark mode, so use the stronger token. */}
                    <div className="h-px bg-line-strong" />

                    <p className="mt-6 text-[0.72rem] text-fg-subtle">
                        © {range} {site.author.name}
                        {site.footer.license ? (
                            <>
                                {' · '}
                                {site.footer.licenseUrl ? (
                                    <a
                                        href={site.footer.licenseUrl}
                                        className="underline decoration-dotted underline-offset-2 hover:text-fg-muted"
                                        rel="noreferrer license"
                                    >
                                        {site.footer.license}
                                    </a>
                                ) : (
                                    site.footer.license
                                )}
                            </>
                        ) : null}
                    </p>
                </div>
            </div>
        </footer>
    );
}
