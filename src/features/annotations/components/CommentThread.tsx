'use client';

import {
    CornerDownRightIcon,
    FlagIcon,
    HeartIcon,
    Trash2Icon,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ReactElement } from 'react';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { formatTimestamp } from '@/lib/format';
import { cn } from '@/lib/utils';

import type {
    DeleteCommentResult,
    ReplyResult,
} from '../hooks/useAnnotationThreads';
import { ANNOTATION_LIMITS } from '../types';
import type { AnnotationCommentDto } from '../types';
import { RelativeTime } from '@/components/ui/relative-time';
import { RichText } from '@/features/comments/lib/rich-text';
import { CommentComposer } from './CommentComposer';
import { ReportMenu } from './ReportMenu';

export type CommentThreadProps = {
    comments: AnnotationCommentDto[];
    loading: boolean;
    error: string | null;
    onRetry: () => void;
    onReply: (content: string, parentId: string | null) => Promise<ReplyResult>;
    onDeleteComment: (commentId: string) => Promise<DeleteCommentResult>;
    /** Toggle the viewer's like on one comment. */
    onLike?: (comment: AnnotationCommentDto) => void;
    className?: string;
};

type CommentNode = {
    comment: AnnotationCommentDto;
    children: CommentNode[];
    depth: number;
};

const PENDING_COMMENT_PREFIX = 'pending-comment-';

/** Flat comment list → tree, tolerating orphaned `parentId`s and cycles. */
export function buildCommentTree(
    comments: readonly AnnotationCommentDto[],
): CommentNode[] {
    const nodes = new Map<string, CommentNode>();
    for (const comment of comments) {
        nodes.set(comment.id, { comment, children: [], depth: 1 });
    }

    const roots: CommentNode[] = [];
    for (const node of nodes.values()) {
        const parentId = node.comment.parentId;
        const parent = parentId ? nodes.get(parentId) : undefined;
        if (parent) parent.children.push(node);
        else roots.push(node);
    }

    const assignDepth = (node: CommentNode, depth: number): void => {
        node.depth = depth;
        for (const child of node.children) assignDepth(child, depth + 1);
    };
    for (const root of roots) assignDepth(root, 1);

    const sortNodes = (list: CommentNode[]): void => {
        list.sort(
            (a, b) =>
                a.comment.createdAt.localeCompare(b.comment.createdAt) ||
                a.comment.id.localeCompare(b.comment.id),
        );
        for (const node of list) sortNodes(node.children);
    };
    sortNodes(roots);

    return roots;
}

/**
 * Threaded comments, newest reply appended at the right depth.
 *
 * The opening comment is depth 1; replies may nest to
 * `ANNOTATION_LIMITS.replyDepthMax`. There are no reactions by design.
 */
export function CommentThread({
    comments,
    loading,
    error,
    onRetry,
    onReply,
    onDeleteComment,
    onLike,
    className,
}: CommentThreadProps): ReactElement {
    const tree = useMemo(() => buildCommentTree(comments), [comments]);
    const [replyingTo, setReplyingTo] = useState<string | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);
    const [pendingDelete, setPendingDelete] =
        useState<AnnotationCommentDto | null>(null);

    const handleDelete = async (
        comment: AnnotationCommentDto,
    ): Promise<void> => {
        const result = await onDeleteComment(comment.id);
        if (!result.ok) setActionError(result.message);
    };

    if (loading && comments.length === 0) {
        return (
            <div className={cn('space-y-3', className)} aria-busy="true">
                <div className="h-3 w-1/3 animate-pulse rounded bg-surface-muted" />
                <div className="h-3 w-3/4 animate-pulse rounded bg-surface-muted" />
                <div className="h-3 w-2/3 animate-pulse rounded bg-surface-muted" />
                <p className="sr-only" role="status">
                    正在加载评论…
                </p>
            </div>
        );
    }

    if (error && comments.length === 0) {
        return (
            <div className={cn('space-y-2', className)}>
                <p className="text-xs text-fg-muted" role="alert">
                    评论加载失败：{error}
                </p>
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={onRetry}
                >
                    重试
                </Button>
            </div>
        );
    }

    return (
        <div className={cn('space-y-3', className)}>
            {tree.length === 0 ? (
                <p className="text-xs text-fg-subtle">还没有回复。</p>
            ) : (
                <ol className="space-y-3">
                    {tree.map((node) => (
                        <CommentItem
                            key={node.comment.id}
                            node={node}
                            replyingTo={replyingTo}
                            onReplyToggle={(id) =>
                                setReplyingTo((current) =>
                                    current === id ? null : id,
                                )
                            }
                            onReply={async (parentId, content) => {
                                const result = await onReply(content, parentId);
                                if (result.ok) setReplyingTo(null);
                                return result;
                            }}
                            onDelete={(comment) => setPendingDelete(comment)}
                            onLike={onLike}
                        />
                    ))}
                </ol>
            )}

            {actionError ? (
                <p className="text-xs text-danger" role="alert">
                    {actionError}
                </p>
            ) : null}

            <ConfirmDialog
                open={pendingDelete !== null}
                onOpenChange={(open) => {
                    if (!open) setPendingDelete(null);
                }}
                title="删除这条回复？"
                description="删除后不可恢复，这条回复会显示为占位。"
                confirmLabel="删除"
                danger
                onConfirm={() => {
                    const target = pendingDelete;
                    setPendingDelete(null);
                    if (target) void handleDelete(target);
                }}
            />
        </div>
    );
}

type CommentItemProps = {
    node: CommentNode;
    replyingTo: string | null;
    onReplyToggle: (commentId: string) => void;
    onReply: (parentId: string, content: string) => Promise<ReplyResult>;
    onDelete: (comment: AnnotationCommentDto) => void;
    onLike?: (comment: AnnotationCommentDto) => void;
};

function CommentItem({
    node,
    replyingTo,
    onReplyToggle,
    onReply,
    onDelete,
    onLike,
}: CommentItemProps): ReactElement {
    const { comment, children, depth } = node;
    const hidden = comment.status === 'hidden';
    const deleted = comment.status === 'deleted';
    const pending = comment.id.startsWith(PENDING_COMMENT_PREFIX);
    const initial = comment.author.displayName.slice(0, 1) || '?';
    const canReply = depth < ANNOTATION_LIMITS.replyDepthMax && !deleted;

    return (
        <li data-comment-id={comment.id} data-depth={depth}>
            <article className={cn(pending && 'opacity-70')}>
                <header className="flex items-center gap-1.5 text-[0.7rem] text-fg-subtle">
                    <Avatar className="size-6">
                        {comment.author.avatarUrl ? (
                            <AvatarImage
                                src={comment.author.avatarUrl}
                                alt=""
                                loading="lazy"
                            />
                        ) : null}
                        <AvatarFallback>{initial}</AvatarFallback>
                    </Avatar>
                    <span className="max-w-[7rem] truncate font-medium text-fg-muted">
                        {comment.author.displayName}
                    </span>
                    {comment.isMine ? <Badge variant="accent">我</Badge> : null}
                    {comment.canModerate && !comment.isMine ? (
                        <Badge variant="outline">管理员</Badge>
                    ) : null}
                    <RelativeTime value={comment.createdAt} />
                </header>

                {hidden || deleted ? (
                    <p className="mt-1 whitespace-pre-wrap break-words text-sm italic leading-relaxed text-fg-subtle">
                        {hidden ? '【已隐藏】' : '该回复已删除'}
                    </p>
                ) : (
                    <RichText
                        text={comment.content}
                        className="mt-1 text-fg-muted"
                        title={formatTimestamp(comment.createdAt)}
                    />
                )}

                {pending ? (
                    <p
                        className="mt-1 text-[0.7rem] text-fg-subtle"
                        role="status"
                    >
                        发布中…
                    </p>
                ) : null}

                <div className="mt-1 flex items-center gap-1">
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
                        onClick={() => onLike?.(comment)}
                        disabled={onLike === undefined}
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
                            onClick={() => onReplyToggle(comment.id)}
                            aria-expanded={replyingTo === comment.id}
                            aria-label={`回复 ${comment.author.displayName}`}
                        >
                            <CornerDownRightIcon aria-hidden />
                            回复
                        </Button>
                    ) : null}
                    {comment.canDelete && !deleted ? (
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            className="size-6"
                            aria-label="删除回复"
                            title="删除回复"
                            onClick={() => void onDelete(comment)}
                        >
                            <Trash2Icon aria-hidden />
                        </Button>
                    ) : null}
                    {!comment.isMine && !deleted ? (
                        <ReportMenu
                            targetType="comment"
                            targetId={comment.id}
                            trigger={(open) => (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-sm"
                                    className="size-6"
                                    aria-label="举报回复"
                                    title="举报回复"
                                    onClick={open}
                                >
                                    <FlagIcon aria-hidden />
                                </Button>
                            )}
                        />
                    ) : null}
                </div>

                {replyingTo === comment.id ? (
                    <div className="mt-2">
                        <CommentComposer
                            compact
                            autoFocus
                            submitLabel="回复"
                            placeholder={`回复 ${comment.author.displayName}…`}
                            onSubmit={(content) => onReply(comment.id, content)}
                            onCancel={() => onReplyToggle(comment.id)}
                        />
                    </div>
                ) : null}
            </article>

            {children.length > 0 ? (
                <ol
                    className="mt-2 space-y-3 border-l border-line/70 pl-3"
                    aria-label={`${comment.author.displayName} 的回复`}
                >
                    {children.map((child) => (
                        <CommentItem
                            key={child.comment.id}
                            node={child}
                            replyingTo={replyingTo}
                            onReplyToggle={onReplyToggle}
                            onReply={onReply}
                            onDelete={onDelete}
                            onLike={onLike}
                        />
                    ))}
                </ol>
            ) : null}
        </li>
    );
}
