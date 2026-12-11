import type { Metadata } from 'next';
import Link from '@/components/layout/link';
import { notFound } from 'next/navigation';

import {
    ExternalLinkIcon,
    EyeIcon,
    EyeOffIcon,
    RotateCcwIcon,
    Trash2Icon,
} from 'lucide-react';

import { getPostBySlug } from '@/content';
import type { AnnotationCommentDto } from '@/features/annotations/types';
import { toAnnotationDto, toCommentDto } from '@/server/database/mappers';
import { findAnnotationById } from '@/server/database/repositories/annotations';
import { listCommentsByAnnotation } from '@/server/database/repositories/comments';
import { countOpenReportsForTarget } from '@/server/database/repositories/reports';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { AdminAccessNotice } from '@/features/dashboard/components/access-notice';
import { ActionButton } from '@/features/dashboard/components/action-button';
import { ConfirmAction } from '@/features/dashboard/components/confirm-action';
import { CopyButton } from '@/features/dashboard/components/copy-button';
import {
    EmptyState,
    ErrorCard,
} from '@/features/dashboard/components/empty-state';
import { PageHeading } from '@/features/dashboard/components/page-heading';
import {
    AnnotationStatusBadge,
    CommentStatusBadge,
    UserRoleBadge,
} from '@/features/dashboard/components/status-badge';
import {
    deleteAnnotation,
    deleteComment,
    hideAnnotation,
    hideComment,
    restoreAnnotation,
    restoreComment,
} from '@/app/admin/annotations/actions';
import { resolveAdminAccess } from '@/features/dashboard/lib/admin-context';
import {
    excerpt,
    formatNumber,
    formatTimestamp,
} from '@/features/dashboard/lib/format';
import { isSafeId } from '@/features/dashboard/lib/query';
import { attempt } from '@/features/dashboard/lib/result';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: '批注详情 · 社区管理' };

function initials(name: string): string {
    const trimmed = name.trim();
    return trimmed === '' ? '?' : trimmed.slice(0, 2).toUpperCase();
}

function CommentItem({ comment }: { comment: AnnotationCommentDto }) {
    const deleted = comment.status === 'deleted';
    const name = comment.author.displayName || comment.author.username;

    return (
        <li
            className={
                comment.parentId === null
                    ? 'rounded-lg border border-line bg-surface p-3'
                    : 'ml-5 rounded-lg border border-line bg-surface p-3 sm:ml-8'
            }
        >
            <div className="flex flex-wrap items-center gap-2">
                <Avatar className="size-6">
                    {comment.author.avatarUrl !== null ? (
                        <AvatarImage src={comment.author.avatarUrl} alt="" />
                    ) : null}
                    <AvatarFallback>{initials(name)}</AvatarFallback>
                </Avatar>
                <span className="text-[0.82rem] font-medium text-fg">
                    {name}
                </span>
                <span className="text-[0.75rem] text-fg-subtle">
                    @{comment.author.username}
                </span>
                {comment.author.role === 'admin' ? (
                    <UserRoleBadge role="admin" />
                ) : null}
                {comment.status !== 'active' ? (
                    <CommentStatusBadge status={comment.status} />
                ) : null}
                <time
                    dateTime={comment.createdAt}
                    title={formatTimestamp(comment.createdAt)}
                    className="ml-auto text-[0.72rem] text-fg-subtle"
                >
                    {formatTimestamp(comment.createdAt)}
                </time>
            </div>

            <p
                className={
                    deleted
                        ? 'mt-2 text-[0.85rem] italic leading-relaxed text-fg-subtle'
                        : 'mt-2 whitespace-pre-wrap text-[0.88rem] leading-relaxed text-fg'
                }
            >
                {deleted ? '该评论已被删除，内容不再显示。' : comment.content}
            </p>

            <div className="mt-2 flex flex-wrap items-center gap-2">
                {deleted ? null : comment.status === 'active' ? (
                    <ActionButton
                        action={hideComment}
                        fields={{ id: comment.id }}
                        label="隐藏"
                        pendingLabel="隐藏中…"
                        variant="ghost"
                        icon={<EyeOffIcon className="size-3.5" />}
                    />
                ) : (
                    <ActionButton
                        action={restoreComment}
                        fields={{ id: comment.id }}
                        label="恢复"
                        pendingLabel="恢复中…"
                        variant="ghost"
                        icon={<EyeIcon className="size-3.5" />}
                    />
                )}
                {deleted ? null : (
                    <ConfirmAction
                        action={deleteComment}
                        fields={{ id: comment.id }}
                        title="删除这条评论？"
                        description="删除是软删除：站点上不再显示内容，但记录会保留在数据库中供审计。"
                        confirmLabel="删除评论"
                        trigger={{
                            label: '删除',
                            icon: <Trash2Icon className="size-3.5" />,
                            variant: 'ghost',
                            size: 'sm',
                        }}
                    />
                )}
            </div>
        </li>
    );
}

export default async function AdminAnnotationDetailPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const access = await resolveAdminAccess();
    if (access.status !== 'ok') return <AdminAccessNotice access={access} />;

    const { id } = await params;
    if (!isSafeId(id)) notFound();

    const loaded = await attempt(async () => {
        const row = await findAnnotationById(access.db, id);
        if (row === null) return null;
        const [comments, openReports] = await Promise.all([
            listCommentsByAnnotation(access.db, id, { isModerator: true }),
            countOpenReportsForTarget(access.db, 'annotation', id),
        ]);
        return {
            annotation: toAnnotationDto(row, access.viewer),
            comments: comments.map((comment) =>
                toCommentDto(comment, access.viewer),
            ),
            openReports,
        };
    });

    if (!loaded.ok) {
        return (
            <div className="flex flex-col gap-5">
                <PageHeading title="批注详情" />
                <ErrorCard title="无法读取批注" message={loaded.message} />
            </div>
        );
    }

    if (loaded.data === null) notFound();

    const { annotation, comments, openReports } = loaded.data;
    const article = getPostBySlug(annotation.articleSlug);
    const canHide =
        annotation.status === 'active' || annotation.status === 'orphaned';
    const canRestore = annotation.status === 'hidden';
    const canDelete = annotation.status !== 'deleted';

    return (
        <div className="flex flex-col gap-5">
            <PageHeading
                title="批注详情"
                actions={
                    <>
                        {article !== undefined ? (
                            <Button
                                variant="secondary"
                                size="sm"
                                asChild
                                className="gap-1.5"
                            >
                                <Link href={`/posts/${annotation.articleSlug}`}>
                                    <ExternalLinkIcon className="size-3.5" />
                                    在站点中打开
                                </Link>
                            </Button>
                        ) : null}
                        <CopyButton
                            value={annotation.id}
                            label="复制批注 ID"
                            withLabel
                            variant="secondary"
                            size="sm"
                        />
                    </>
                }
            />

            {openReports > 0 ? (
                <Card
                    variant="solid"
                    padding="sm"
                    className="border-warning/40"
                    role="status"
                >
                    <p className="text-[0.82rem] leading-relaxed text-fg-muted">
                        该批注有 {formatNumber(openReports)} 条待处理举报。
                        <Link
                            href="/admin/reports?status=open"
                            className="ml-1 text-accent underline-offset-4 hover:underline"
                        >
                            打开举报队列
                        </Link>
                    </p>
                </Card>
            ) : null}

            <Card variant="solid" padding="none" className="overflow-hidden">
                <CardHeader className="gap-2 border-b border-line p-5">
                    <div className="flex flex-wrap items-center gap-2">
                        <CardTitle>选中文本</CardTitle>
                        <AnnotationStatusBadge status={annotation.status} />
                        {annotation.isOrphaned ? (
                            <span className="text-[0.75rem] text-fg-subtle">
                                锚点在当前文章中已无法定位
                            </span>
                        ) : null}
                        <span className="ml-auto text-[0.75rem] text-fg-subtle">
                            {formatNumber(annotation.commentCount)} 条评论 ·{' '}
                            {formatNumber(annotation.reportCount)} 条举报
                        </span>
                    </div>
                </CardHeader>
                <CardContent className="flex flex-col gap-4 p-5">
                    <blockquote className="rounded-md border-l-2 border-accent/60 bg-surface-muted/60 px-4 py-3 text-[0.95rem] leading-relaxed text-fg">
                        {excerpt(annotation.selectedText, 600) ||
                            '（空选中文本）'}
                    </blockquote>
                    <dl className="grid gap-3 text-[0.8rem] sm:grid-cols-2">
                        <div className="flex flex-col gap-1">
                            <dt className="text-fg-subtle">前文</dt>
                            <dd className="break-all font-mono text-[0.78rem] text-fg-muted">
                                {annotation.selector.prefix === ''
                                    ? '（无）'
                                    : `…${annotation.selector.prefix}`}
                            </dd>
                        </div>
                        <div className="flex flex-col gap-1">
                            <dt className="text-fg-subtle">后文</dt>
                            <dd className="break-all font-mono text-[0.78rem] text-fg-muted">
                                {annotation.selector.suffix === ''
                                    ? '（无）'
                                    : `${annotation.selector.suffix}…`}
                            </dd>
                        </div>
                        <div className="flex flex-col gap-1">
                            <dt className="text-fg-subtle">文章</dt>
                            <dd className="flex flex-wrap items-center gap-2 text-fg-muted">
                                <span>
                                    {article?.title ?? annotation.articleSlug}
                                </span>
                                <code className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[0.72rem]">
                                    {annotation.articleSlug}
                                </code>
                                {article === undefined ? (
                                    <span className="text-[0.72rem] text-warning">
                                        该文章不在内容索引中
                                    </span>
                                ) : null}
                            </dd>
                        </div>
                        <div className="flex flex-col gap-1">
                            <dt className="text-fg-subtle">
                                文章内容哈希（创建时）
                            </dt>
                            <dd className="flex flex-wrap items-center gap-1.5 text-fg-muted">
                                <code className="break-all font-mono text-[0.72rem]">
                                    {annotation.contentHash}
                                </code>
                                <CopyButton
                                    value={annotation.contentHash}
                                    label="复制哈希"
                                />
                                <span className="text-[0.72rem] text-fg-subtle">
                                    修订 {annotation.articleRevision}
                                </span>
                            </dd>
                        </div>
                        <div className="flex flex-col gap-1">
                            <dt className="text-fg-subtle">作者</dt>
                            <dd className="flex flex-wrap items-center gap-1.5 text-fg-muted">
                                <span>
                                    {annotation.author.displayName ||
                                        annotation.author.username}
                                </span>
                                <span className="text-[0.72rem] text-fg-subtle">
                                    @{annotation.author.username}
                                </span>
                                <UserRoleBadge role={annotation.author.role} />
                            </dd>
                        </div>
                        <div className="flex flex-col gap-1">
                            <dt className="text-fg-subtle">时间</dt>
                            <dd className="text-fg-muted">
                                创建 {formatTimestamp(annotation.createdAt)}
                                <span className="mx-1 text-fg-subtle">·</span>
                                更新 {formatTimestamp(annotation.updatedAt)}
                            </dd>
                        </div>
                    </dl>
                </CardContent>
            </Card>

            <section
                aria-labelledby="moderation-actions-heading"
                className="flex flex-col gap-2"
            >
                <h2
                    id="moderation-actions-heading"
                    className="text-[0.95rem] font-semibold text-fg"
                >
                    审核动作
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                    {canHide ? (
                        <ConfirmAction
                            action={hideAnnotation}
                            fields={{ id: annotation.id }}
                            title="隐藏这条批注？"
                            description="隐藏后批注与整条线程会从文章页面消失，作者也无法继续回复。可以随时恢复。"
                            confirmLabel="隐藏批注"
                            trigger={{
                                label: '隐藏',
                                icon: <EyeOffIcon className="size-3.5" />,
                                variant: 'secondary',
                                size: 'sm',
                            }}
                        />
                    ) : null}
                    {canRestore ? (
                        <ConfirmAction
                            action={restoreAnnotation}
                            fields={{ id: annotation.id }}
                            title="恢复显示这条批注？"
                            description="恢复后批注会重新出现在文章页面，并允许作者继续回复。"
                            confirmLabel="恢复批注"
                            tone="default"
                            trigger={{
                                label: '恢复',
                                icon: <RotateCcwIcon className="size-3.5" />,
                                variant: 'secondary',
                                size: 'sm',
                            }}
                        />
                    ) : null}
                    {canDelete ? (
                        <ConfirmAction
                            action={deleteAnnotation}
                            fields={{ id: annotation.id }}
                            title="删除这条批注？"
                            description="删除会同时软删除整条评论线程。这是不可逆的审核动作：站点上不再显示，但数据库保留记录用于审计。"
                            confirmLabel="删除批注及评论"
                            trigger={{
                                label: '删除',
                                icon: <Trash2Icon className="size-3.5" />,
                                variant: 'danger',
                                size: 'sm',
                            }}
                        />
                    ) : (
                        <p className="text-[0.8rem] text-fg-subtle">
                            该批注已被删除，不会在站点上显示。
                        </p>
                    )}
                </div>
            </section>

            <section
                aria-labelledby="thread-heading"
                className="flex flex-col gap-3"
            >
                <h2
                    id="thread-heading"
                    className="text-[0.95rem] font-semibold text-fg"
                >
                    评论线程
                </h2>
                {comments.length === 0 ? (
                    <EmptyState title="这条批注没有评论" />
                ) : (
                    <ul className="flex flex-col gap-2">
                        {comments.map((comment) => (
                            <CommentItem key={comment.id} comment={comment} />
                        ))}
                    </ul>
                )}
            </section>
        </div>
    );
}
