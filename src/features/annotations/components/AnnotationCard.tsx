'use client';

import { FlagIcon, MessageSquareIcon, Trash2Icon } from 'lucide-react';
import type { ReactElement } from 'react';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { RelativeTime } from '@/components/ui/relative-time';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

import { ANNOTATION_STATUS_LABELS } from '../types';
import type { AnnotationDto } from '../types';
import { PENDING_ID_PREFIX } from '../hooks/useAnnotations';
import { ReportMenu } from './ReportMenu';

export type AnnotationCardProps = {
    annotation: AnnotationDto;
    /** True when the anchor can still be located in the current article text. */
    orphaned: boolean;
    active: boolean;
    replyCount: number;
    onSelect: () => void;
    onHover?: (hovering: boolean) => void;
    onDelete?: () => void;
    onReported?: () => void;
    className?: string;
    /** Denser layout for the popover header. */
    compact?: boolean;
};

/**
 * One annotation in the sidebar list.
 *
 * Hidden/deleted annotations show a placeholder instead of their quoted text;
 * the API only sends those rows to their author or to moderators.
 */
export function AnnotationCard({
    annotation,
    orphaned,
    active,
    replyCount,
    onSelect,
    onHover,
    onDelete,
    onReported,
    className,
    compact = false,
}: AnnotationCardProps): ReactElement {
    const pending = annotation.id.startsWith(PENDING_ID_PREFIX);
    const hidden = annotation.status === 'hidden';
    const deleted = annotation.status === 'deleted';
    const excerpt = hidden
        ? '【已隐藏】'
        : deleted
          ? '【已删除】'
          : annotation.selectedText;
    const initial = annotation.author.displayName.slice(0, 1) || '?';

    return (
        <li
            className={cn(
                'relative rounded-lg border transition-colors duration-150',
                active
                    ? 'border-accent/70 bg-accent-soft/40'
                    : 'border-line/70 bg-surface/55 hover:border-line-strong hover:bg-surface/80',
                pending && 'opacity-70',
                compact ? 'p-2.5' : 'p-3',
                className,
            )}
            data-annotation-card={annotation.id}
            data-active={active ? 'true' : undefined}
            onMouseEnter={() => onHover?.(true)}
            onMouseLeave={() => onHover?.(false)}
        >
            <div className="flex items-start gap-2">
                <Avatar className={compact ? 'size-6' : 'size-7'}>
                    {annotation.author.avatarUrl ? (
                        <AvatarImage
                            src={annotation.author.avatarUrl}
                            alt=""
                            loading="lazy"
                        />
                    ) : null}
                    <AvatarFallback>{initial}</AvatarFallback>
                </Avatar>

                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[0.7rem] text-fg-subtle">
                        <span className="max-w-[8rem] truncate font-medium text-fg-muted">
                            {annotation.author.displayName}
                        </span>
                        <span aria-hidden>·</span>
                        <RelativeTime value={annotation.createdAt} />
                        {annotation.isMine ? (
                            <Badge variant="accent">我</Badge>
                        ) : null}
                        {orphaned ? (
                            <Badge variant="warning">定位失效</Badge>
                        ) : null}
                        {annotation.status === 'hidden' ? (
                            <Badge variant="danger">已隐藏</Badge>
                        ) : null}
                        {annotation.status === 'deleted' ? (
                            <Badge variant="outline">
                                {ANNOTATION_STATUS_LABELS.deleted}
                            </Badge>
                        ) : null}
                    </div>

                    <button
                        type="button"
                        onClick={onSelect}
                        className="mt-1 block w-full rounded-sm text-left"
                        aria-label={`查看批注：${excerpt.slice(0, 30)}`}
                    >
                        <span
                            className={cn(
                                'block text-sm leading-relaxed',
                                hidden || deleted
                                    ? 'text-fg-subtle italic'
                                    : 'text-fg-muted',
                                compact ? 'line-clamp-2' : 'line-clamp-3',
                            )}
                        >
                            {excerpt}
                        </span>
                    </button>

                    <div className="mt-1.5 flex items-center gap-1">
                        <span className="inline-flex items-center gap-1 text-[0.7rem] text-fg-subtle">
                            <MessageSquareIcon className="size-3" aria-hidden />
                            {replyCount}
                            <span className="sr-only">条回复</span>
                        </span>

                        {pending ? (
                            <span
                                className="ml-1 text-[0.7rem] text-fg-subtle"
                                role="status"
                            >
                                发布中…
                            </span>
                        ) : null}

                        <span className="ml-auto flex items-center gap-0.5">
                            {onDelete && annotation.canDelete && !deleted ? (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-sm"
                                    aria-label="删除批注"
                                    title="删除批注"
                                    onClick={onDelete}
                                >
                                    <Trash2Icon aria-hidden />
                                </Button>
                            ) : null}
                            {!annotation.isMine && !deleted ? (
                                <ReportMenu
                                    targetType="annotation"
                                    targetId={annotation.id}
                                    onSubmitted={onReported}
                                    trigger={(open) => (
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon-sm"
                                            aria-label="举报批注"
                                            title="举报批注"
                                            onClick={open}
                                        >
                                            <FlagIcon aria-hidden />
                                        </Button>
                                    )}
                                />
                            ) : null}
                        </span>
                    </div>
                </div>
            </div>
        </li>
    );
}
