import type { Metadata } from 'next';

import { CodeBlock } from '@/components/article/code-block';
import { CodeEnhancer } from '@/components/article/code-enhancer';
import { PageHeader } from '@/components/layout/page-header';
import { ArticleComments } from '@/features/comments/article-comments';
import { getFriends, getSite } from '@/content';
import type { Friend } from '@/content/types';
import { buildMetadata } from '@/lib/seo';

export const metadata: Metadata = buildMetadata({
    title: '友情链接',
    description: '朋友们的站点。',
    path: '/friends',
});

function initialOf(name: string): string {
    return Array.from(name.trim())[0] ?? '?';
}

function FriendCard({ friend }: { friend: Friend }) {
    return (
        <a
            href={friend.url}
            target="_blank"
            rel="noreferrer"
            className="group mb-4 break-inside-avoid flex items-start gap-3 rounded-lg border border-line bg-surface p-4 transition-colors hover:border-line-strong"
        >
            {friend.avatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                    src={friend.avatar}
                    alt=""
                    width={40}
                    height={40}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="size-10 shrink-0 rounded-full border border-line object-cover"
                />
            ) : (
                <span
                    aria-hidden="true"
                    className="grid size-10 shrink-0 place-items-center rounded-full border border-line bg-surface-muted font-mono text-[0.9rem] text-fg-subtle"
                >
                    {initialOf(friend.name)}
                </span>
            )}
            <span className="min-w-0">
                <span className="block truncate text-[0.92rem] font-medium text-fg transition-colors group-hover:text-accent">
                    {friend.name}
                </span>
                {friend.description ? (
                    <span className="mt-1 block text-[0.8rem] leading-relaxed text-fg-muted">
                        {friend.description}
                    </span>
                ) : null}
            </span>
        </a>
    );
}

const FRIEND_TEMPLATE = `{
  "name": "Your Name",
  "url": "https://your-site.com",
  "avatar": "https://your-site.com/avatar.png",
  "desc": "A short description of your site."
}`;

function FriendApplication({ email }: { email?: string }) {
    return (
        <section aria-labelledby="friend-apply" className="mt-12">
            <h2
                id="friend-apply"
                className="text-[0.95rem] font-semibold text-fg"
            >
                申请友链
            </h2>
            <p className="mt-2 text-[0.82rem] leading-relaxed text-fg-muted">
                把你的站点信息按下面的格式发到{' '}
                {email ? (
                    <a
                        href={`mailto:${email}`}
                        className="text-accent underline underline-offset-2"
                    >
                        {email}
                    </a>
                ) : (
                    '站点邮箱'
                )}
                ，或者直接在下方评论区留言。
            </p>
            <div className="mt-3">
                <CodeBlock code={FRIEND_TEMPLATE} language="json" />
            </div>
            <p className="mt-2 text-[0.72rem] leading-relaxed text-fg-subtle">
                name 与 url 必填；desc（也接受 description）和 avatar
                可选，头像留空时显示首字母。
            </p>
        </section>
    );
}

export default function FriendsPage() {
    const friends = getFriends();
    const site = getSite();

    return (
        <div className="container-page max-w-3xl">
            <PageHeader
                eyebrow="Friends"
                title="友情链接"
                description="朋友们的站点。"
            />

            {friends.length === 0 ? (
                <p className="rounded-lg border border-dashed border-line-strong p-8 text-center text-sm text-fg-muted">
                    还没有添加友情链接。
                </p>
            ) : (
                <div className="columns-1 gap-4 sm:columns-2">
                    {/*
                      Masonry, like the project cards on the home page: CSS columns
                      keep each card at its own height so a short introduction
                      leaves no gap.
                    */}
                    {friends.map((friend) => (
                        <FriendCard key={friend.url} friend={friend} />
                    ))}
                </div>
            )}

            <FriendApplication email={site.author.socials.email} />

            {site.features.comments ? (
                <ArticleComments articleSlug="page:friends" />
            ) : null}

            {/* One delegated listener powers the copy button of the block above. */}
            <CodeEnhancer />
        </div>
    );
}
