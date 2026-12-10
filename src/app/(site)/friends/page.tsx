import type { Metadata } from 'next'

import { PageHeader } from '@/components/layout/page-header'
import { getFriends } from '@/content'
import type { Friend } from '@/content/types'
import { buildMetadata } from '@/lib/seo'

export const metadata: Metadata = buildMetadata({
    title: '友情链接',
    description: '朋友们的站点。',
    path: '/friends',
})

function initialOf(name: string): string {
    return Array.from(name.trim())[0] ?? '?'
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
    )
}

export default function FriendsPage() {
    const friends = getFriends()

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
        </div>
    )
}
