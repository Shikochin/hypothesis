'use client';

import { MessageSquareIcon } from 'lucide-react';

import { useDeferredComponent } from '@/lib/use-deferred-component';
import { useNearViewport } from '@/lib/use-near-viewport';
import { cn } from '@/lib/utils';

const loadComments = () =>
    import('./article-comments-content').then(
        (module) => module.ArticleCommentsContent,
    );

export type ArticleCommentsProps = {
    articleSlug: string;
    /** Where GitHub sign-in should return to; derived from the slug by default. */
    loginReturnTo?: string;
    className?: string;
};

export function ArticleComments({ className, ...props }: ArticleCommentsProps) {
    const { ref, near } = useNearViewport<HTMLElement>();
    const {
        Component: Content,
        failed,
        retry,
    } = useDeferredComponent(loadComments, near);

    return (
        <section
            ref={ref}
            id="comments"
            aria-labelledby="comments-heading"
            className={cn('article-shell mt-16', className)}
        >
            {Content ? (
                <Content key={props.articleSlug} {...props} />
            ) : (
                <>
                    <div className="mb-5 flex items-center gap-2">
                        <MessageSquareIcon
                            className="size-4 text-fg-subtle"
                            aria-hidden
                        />
                        <h2
                            id="comments-heading"
                            className="text-[0.95rem] font-semibold text-fg"
                        >
                            评论
                        </h2>
                    </div>
                    {failed ? (
                        <button
                            type="button"
                            onClick={retry}
                            className="link-quiet text-sm"
                        >
                            评论加载失败，点击重试
                        </button>
                    ) : (
                        <div
                            aria-hidden="true"
                            className="h-24 rounded-lg border border-line bg-surface-muted/50"
                        />
                    )}
                </>
            )}
        </section>
    );
}
