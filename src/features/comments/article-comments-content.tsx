'use client';

import {
    CornerDownRightIcon,
    HeartIcon,
    MessageSquareIcon,
    Trash2Icon,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { ReactElement } from 'react';

import type { ArticleCommentsProps } from './article-comments';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { RelativeTime } from '@/components/ui/relative-time';
import { cn } from '@/lib/utils';

import {
    buildLoginUrl,
    isAbortError,
    toErrorMessage,
} from '@/features/annotations/api/client';
import { CommentComposer } from '@/features/annotations/components/CommentComposer';
import type { ReplyResult } from '@/features/annotations/hooks/useAnnotationThreads';
import {
    ensureSession,
    useSessionStore,
} from '@/features/annotations/hooks/useSession';

import { RichText } from './lib/rich-text';
import {
    createPostComment,
    deletePostComment,
    listPostComments,
    setPostCommentLike,
} from './api';
import type { PostCommentDto } from './types';

type Status = 'loading' | 'ready' | 'error';

/** Reply levels that still get an extra indent; deeper ones stay flush. */
const MAX_INDENT_LEVEL = 4;

/** `page:friends` stores comments under a page slug; link back to `/friends`. */
function defaultLoginPath(articleSlug: string): string {
    return articleSlug.startsWith('page:')
        ? `/${articleSlug.slice('page:'.length)}`
        : `/posts/${articleSlug}`;
}

/**
 * Article comments, owned by the site.
 *
 * Identity is the session cookie (the same GitHub login as annotations), so a
 * comment and an annotation always agree on who the reader is. The list renders
 * once on the client: article pages are static, and the server-rendered shell
 * only needs the heading plus a skeleton until it approaches the viewport.
 */
export function ArticleCommentsContent({
    articleSlug,
    loginReturnTo,
}: Omit<ArticleCommentsProps, 'className'>): ReactElement {
    const session = useSessionStore();
    const [comments, setComments] = useState<PostCommentDto[]>([]);
    const [status, setStatus] = useState<Status>('loading');
    const [error, setError] = useState<string | null>(null);
    const [replyingTo, setReplyingTo] = useState<string | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);
    const [reloadKey, setReloadKey] = useState(0);
    const [pendingDelete, setPendingDelete] = useState<PostCommentDto | null>(
        null,
    );

    const loginHref = buildLoginUrl(
        loginReturnTo ?? defaultLoginPath(articleSlug),
    );

    useEffect(() => {
        void ensureSession();
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        setStatus('loading');
        setError(null);
        listPostComments(articleSlug, { signal: controller.signal })
            .then((next) => {
                setComments(next);
                setStatus('ready');
            })
            .catch((cause: unknown) => {
                if (isAbortError(cause)) return;
                setError(toErrorMessage(cause));
                setStatus('error');
            });
        return () => controller.abort();
    }, [articleSlug, reloadKey]);

    const reload = useCallback(() => setReloadKey((key) => key + 1), []);

    const canComment = session.isAuthenticated && !session.isBanned;

    const submit = useCallback(
        async (
            content: string,
            parentId: string | null,
        ): Promise<ReplyResult> => {
            if (!session.isAuthenticated) {
                return { ok: false, message: '请先登录后再评论。' };
            }
            try {
                const created = await createPostComment(articleSlug, {
                    content,
                    parentId,
                });
                setComments((current) => [...current, created]);
                setReplyingTo(null);
                setActionError(null);
                return { ok: true, comment: null };
            } catch (cause) {
                return { ok: false, message: toErrorMessage(cause) };
            }
        },
        [articleSlug, session.isAuthenticated],
    );

    const toggleLike = useCallback(
        async (comment: PostCommentDto) => {
            if (!session.isAuthenticated) {
                setActionError('登录后即可点赞。');
                return;
            }
            const liked = !comment.likedByMe;
            const optimistic = {
                likeCount: Math.max(0, comment.likeCount + (liked ? 1 : -1)),
                likedByMe: liked,
            };
            // Optimistic: counts are derived server-side, so the response replaces
            // this guess with the truth right after.
            setComments((current) =>
                current.map((item) =>
                    item.id === comment.id ? { ...item, ...optimistic } : item,
                ),
            );
            setActionError(null);
            try {
                const result = await setPostCommentLike(
                    articleSlug,
                    comment.id,
                    liked,
                );
                setComments((current) =>
                    current.map((item) =>
                        item.id === comment.id ? { ...item, ...result } : item,
                    ),
                );
            } catch (cause) {
                setComments((current) =>
                    current.map((item) =>
                        item.id === comment.id
                            ? {
                                  ...item,
                                  likeCount: comment.likeCount,
                                  likedByMe: comment.likedByMe,
                              }
                            : item,
                    ),
                );
                setActionError(toErrorMessage(cause));
            }
        },
        [articleSlug, session.isAuthenticated],
    );

    const remove = useCallback(
        async (comment: PostCommentDto) => {
            try {
                await deletePostComment(articleSlug, comment.id);
                setActionError(null);
                // The server also retires a moderator's replies; re-read instead of
                // guessing what changed.
                reload();
            } catch (cause) {
                setActionError(toErrorMessage(cause));
            }
        },
        [articleSlug, reload],
    );

    const total = comments.filter(
        (comment) => comment.status === 'active',
    ).length;

    // Comments arrive flat (one row per comment); render them as a tree. Depth is
    // in the DTO, but the tree is rebuilt from `parentId` so a dropped row can
    // never leave a dangling indent.
    // Newest comment first; the replies inside a thread keep their reading order
    // (oldest first), so an answer still follows what it answers.
    const byTime = (a: PostCommentDto, b: PostCommentDto) =>
        a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);
    const roots = comments
        .filter((comment) => comment.parentId === null)
        .slice()
        .sort((a, b) => byTime(b, a));
    const byParent = new Map<string, PostCommentDto[]>();
    for (const comment of comments) {
        if (comment.parentId === null) continue;
        const siblings = byParent.get(comment.parentId) ?? [];
        siblings.push(comment);
        byParent.set(comment.parentId, siblings);
    }
    for (const siblings of byParent.values()) siblings.sort(byTime);
    const repliesTo = (id: string) => byParent.get(id) ?? [];
    const findById = (id: string | null) =>
        id === null ? undefined : comments.find((comment) => comment.id === id);

    const renderThread = (
        comment: PostCommentDto,
        level: number,
    ): ReactElement => {
        const replies = repliesTo(comment.id);
        const replyTo = findById(comment.parentId)?.author.displayName ?? null;

        return (
            <li key={comment.id}>
                <CommentRow
                    comment={comment}
                    replyTo={replyTo}
                    canReply={canComment && comment.status === 'active'}
                    replying={replyingTo === comment.id}
                    onReplyToggle={() => setReplyingTo(comment.id)}
                    onCancelReply={() => setReplyingTo(null)}
                    onSubmit={(content) => submit(content, comment.id)}
                    onDelete={() => setPendingDelete(comment)}
                    onLike={() => void toggleLike(comment)}
                />
                {replies.length > 0 ? (
                    <ol
                        className={cn(
                            'mt-3 space-y-4',
                            // Indent the first few levels; deeper chains keep their order but
                            // stop narrowing the column, so a long thread stays readable on a
                            // phone.
                            level < MAX_INDENT_LEVEL
                                ? 'border-l border-line/70 pl-3'
                                : 'pl-0',
                        )}
                    >
                        {replies.map((reply) => renderThread(reply, level + 1))}
                    </ol>
                ) : null}
            </li>
        );
    };

    return (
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
                {total > 0 ? (
                    <span className="text-[0.72rem] tabular-nums text-fg-subtle">
                        {total}
                    </span>
                ) : null}
            </div>

            {status === 'error' ? (
                <div className="mb-6 flex flex-wrap items-center gap-2 rounded-lg border border-danger/40 bg-danger-soft/40 px-3 py-2.5">
                    <p className="text-xs text-fg-muted" role="alert">
                        评论加载失败：{error ?? '未知错误'}
                    </p>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={reload}
                    >
                        重试
                    </Button>
                </div>
            ) : null}

            {session.status === 'loading' ? (
                <div className="mb-8 h-24 animate-pulse rounded-lg border border-line bg-surface-muted/50" />
            ) : canComment ? (
                <div className="mb-8">
                    <CommentComposer
                        placeholder="写下你的评论…"
                        submitLabel="发表评论"
                        onSubmit={(content) => submit(content, null)}
                    />
                </div>
            ) : (
                <div className="mb-8 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface-muted/50 px-4 py-3 text-[0.82rem] text-fg-muted">
                    <p>
                        {session.isBanned
                            ? '账号受限，暂时无法评论。'
                            : '登录后即可参与评论。'}
                    </p>
                    {session.isBanned ? null : (
                        <Button asChild size="sm">
                            <a href={loginHref}>使用 GitHub 登录</a>
                        </Button>
                    )}
                </div>
            )}

            {actionError ? (
                <p className="mb-4 text-xs text-danger" role="alert">
                    {actionError}
                </p>
            ) : null}

            {status === 'loading' && comments.length === 0 ? (
                <ul className="space-y-4" aria-busy="true">
                    {[0, 1].map((key) => (
                        <li key={key} className="space-y-2">
                            <div className="flex items-center gap-2">
                                <div className="size-6 animate-pulse rounded-full bg-surface-muted" />
                                <div className="h-3 w-24 animate-pulse rounded bg-surface-muted" />
                            </div>
                            <div className="h-3 w-3/4 animate-pulse rounded bg-surface-muted" />
                        </li>
                    ))}
                    <li className="sr-only" role="status">
                        正在加载评论…
                    </li>
                </ul>
            ) : null}

            {status === 'ready' && roots.length === 0 ? (
                <p className="text-sm text-fg-subtle">
                    还没有评论，来说点什么。
                </p>
            ) : null}

            {roots.length > 0 ? (
                <ol className="space-y-6">
                    {roots.map((root) => renderThread(root, 1))}
                </ol>
            ) : null}

            <ConfirmDialog
                open={pendingDelete !== null}
                onOpenChange={(open) => {
                    if (!open) setPendingDelete(null);
                }}
                title="删除这条评论？"
                description="删除后正文会显示占位，恢复需要管理员在后台处理。"
                confirmLabel="删除"
                danger
                onConfirm={() => {
                    const target = pendingDelete;
                    setPendingDelete(null);
                    if (target) void remove(target);
                }}
            />
        </>
    );
}

type CommentRowProps = {
    comment: PostCommentDto;
    /** Display name of the comment this one answers, when it is a reply. */
    replyTo: string | null;
    canReply: boolean;
    replying: boolean;
    onReplyToggle: () => void;
    onCancelReply: () => void;
    onSubmit: (content: string) => Promise<ReplyResult>;
    onDelete: () => void;
    onLike: () => void;
};

function CommentRow({
    comment,
    replyTo,
    canReply,
    replying,
    onReplyToggle,
    onCancelReply,
    onSubmit,
    onDelete,
    onLike,
}: CommentRowProps): ReactElement {
    const deleted = comment.status === 'deleted';
    const hidden = comment.status === 'hidden';
    const initial = comment.author.displayName.slice(0, 1) || '?';
    const placeholder = deleted
        ? '该评论已删除'
        : hidden
          ? '这条评论已被隐藏'
          : comment.content;

    return (
        <article className={cn(deleted || hidden ? 'opacity-70' : undefined)}>
            <header className="flex items-center gap-1.5 text-[0.72rem] text-fg-subtle">
                <Avatar className="size-7">
                    {comment.author.avatarUrl ? (
                        <AvatarImage
                            src={comment.author.avatarUrl}
                            alt=""
                            loading="lazy"
                        />
                    ) : null}
                    <AvatarFallback>{initial}</AvatarFallback>
                </Avatar>
                <span className="max-w-[9rem] truncate font-medium text-fg-muted">
                    {comment.author.displayName}
                </span>
                {comment.isMine ? <Badge variant="accent">我</Badge> : null}
                <RelativeTime value={comment.createdAt} />
                {replyTo === null ? null : (
                    <span className="min-w-0 truncate">· 回复 @{replyTo}</span>
                )}
            </header>

            {deleted || hidden ? (
                <p className="mt-1.5 whitespace-pre-wrap break-words text-sm italic leading-relaxed text-fg-subtle">
                    {placeholder}
                </p>
            ) : (
                <RichText
                    text={comment.content}
                    className="mt-1.5 text-fg-muted"
                />
            )}

            {deleted ? null : (
                <div className="mt-1.5 flex items-center gap-1">
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className={cn(
                            'h-6 gap-1 px-1.5 text-[0.7rem]',
                            comment.likedByMe
                                ? 'text-accent'
                                : 'text-fg-subtle hover:text-fg',
                        )}
                        aria-label={comment.likedByMe ? '取消点赞' : '点赞'}
                        aria-pressed={comment.likedByMe}
                        title={comment.likedByMe ? '取消点赞' : '点赞'}
                        onClick={onLike}
                    >
                        <HeartIcon
                            className={cn(
                                'size-3.5',
                                comment.likedByMe && 'fill-current',
                            )}
                            aria-hidden
                        />
                        {comment.likeCount > 0 ? (
                            <span className="tabular-nums">
                                {comment.likeCount}
                            </span>
                        ) : null}
                    </Button>
                    {canReply ? (
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-6 px-1.5 text-[0.7rem]"
                            onClick={onReplyToggle}
                            aria-expanded={replying}
                            aria-label={`回复 ${comment.author.displayName}`}
                        >
                            <CornerDownRightIcon aria-hidden />
                            回复
                        </Button>
                    ) : null}
                    {comment.canDelete ? (
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            className="size-6"
                            aria-label="删除评论"
                            title="删除评论"
                            onClick={onDelete}
                        >
                            <Trash2Icon aria-hidden />
                        </Button>
                    ) : null}
                </div>
            )}

            {replying ? (
                <div className="mt-2">
                    <CommentComposer
                        compact
                        autoFocus
                        submitLabel="回复"
                        placeholder={`回复 ${comment.author.displayName}…`}
                        onSubmit={onSubmit}
                        onCancel={onCancelReply}
                    />
                </div>
            ) : null}
        </article>
    );
}
