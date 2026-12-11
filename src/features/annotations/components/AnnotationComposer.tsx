'use client';

import { Loader2Icon, XIcon } from 'lucide-react';
import { useCallback, useId, useRef, useState } from 'react';
import type { ReactElement } from 'react';

import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

import type { Box } from '../lib/range-utils';
import { ANNOTATION_LIMITS } from '../types';
import {
    FloatingPanel,
    FloatingPanelBody,
    FloatingPanelFooter,
} from './FloatingPanel';

export type AnnotationComposerProps = {
    /** Selection box in viewport coordinates; the panel is anchored to it. */
    anchor: Box;
    selectedText: string;
    pending: boolean;
    error: string | null;
    onSubmit: (content: string) => void;
    onCancel: () => void;
    className?: string;
};

/**
 * Opening-comment composer anchored to the selection it will annotate.
 *
 * Uses {@link FloatingPanel}, which measures and clamps the panel before it is
 * shown, so a selection near the site header still opens a fully visible panel.
 * The quote stays visible while the form body scrolls and the actions stay
 * pinned to the bottom edge.
 */
export function AnnotationComposer({
    anchor,
    selectedText,
    pending,
    error,
    onSubmit,
    onCancel,
    className,
}: AnnotationComposerProps): ReactElement {
    const [content, setContent] = useState('');
    const [localError, setLocalError] = useState<string | null>(null);
    const titleId = useId();
    const descriptionId = useId();
    const fieldId = useId();
    const counterId = useId();
    const errorId = useId();
    const textareaRef = useRef<HTMLTextAreaElement | null>(null);

    const submit = useCallback(() => {
        if (pending) return;
        const trimmed = content.trim();
        if (trimmed.length < ANNOTATION_LIMITS.contentMin) {
            setLocalError('写点什么再发布吧。');
            textareaRef.current?.focus();
            return;
        }
        if (trimmed.length > ANNOTATION_LIMITS.contentMax) {
            setLocalError(`最多 ${ANNOTATION_LIMITS.contentMax} 个字符。`);
            textareaRef.current?.focus();
            return;
        }
        setLocalError(null);
        onSubmit(trimmed);
    }, [content, onSubmit, pending]);

    const message = localError ?? error;

    return (
        <FloatingPanel
            anchor={anchor}
            onClose={onCancel}
            labelledBy={titleId}
            describedBy={descriptionId}
            // The textarea manages focus itself.
            autoFocus={false}
            maxHeight={520}
            widthClassName="w-[min(23rem,calc(100vw-1rem))]"
            className={className}
        >
            <form
                className="flex min-h-0 flex-1 flex-col"
                onSubmit={(event) => {
                    event.preventDefault();
                    submit();
                }}
            >
                <header className="flex shrink-0 items-start justify-between gap-2 border-b border-line/70 px-4 py-3">
                    <div>
                        <h2
                            id={titleId}
                            className="text-sm font-semibold text-fg"
                        >
                            添加批注
                        </h2>
                        <p
                            id={descriptionId}
                            className="mt-0.5 text-[0.7rem] text-fg-subtle"
                        >
                            批注会公开显示在这段文字旁边。
                        </p>
                    </div>
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label="关闭批注编辑器"
                        title="关闭"
                        onClick={onCancel}
                    >
                        <XIcon aria-hidden />
                    </Button>
                </header>

                <FloatingPanelBody className="space-y-2 px-4 py-3">
                    <blockquote className="rounded-md border-l-2 border-accent/60 bg-accent-soft/30 px-2.5 py-1.5 text-xs leading-relaxed text-fg-muted">
                        <span className="whitespace-pre-wrap">
                            {selectedText}
                        </span>
                    </blockquote>

                    <label htmlFor={fieldId} className="sr-only">
                        批注内容
                    </label>
                    <Textarea
                        id={fieldId}
                        ref={textareaRef}
                        value={content}
                        autoFocus
                        onChange={(event) => {
                            setContent(event.target.value);
                            if (localError) setLocalError(null);
                        }}
                        onKeyDown={(event) => {
                            if (
                                (event.metaKey || event.ctrlKey) &&
                                event.key === 'Enter'
                            ) {
                                event.preventDefault();
                                submit();
                            }
                        }}
                        placeholder="这条批注想说些什么？"
                        maxLength={ANNOTATION_LIMITS.contentMax}
                        aria-invalid={message ? true : undefined}
                        aria-describedby={`${counterId}${message ? ` ${errorId}` : ''}`}
                        className="min-h-24 text-sm"
                    />
                </FloatingPanelBody>

                <FloatingPanelFooter className="flex items-center justify-between gap-2 px-4 py-2.5">
                    <p
                        id={counterId}
                        className="text-[0.7rem] tabular-nums text-fg-subtle"
                    >
                        {content.length}/{ANNOTATION_LIMITS.contentMax}
                    </p>
                    <div className="flex items-center gap-1.5">
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={onCancel}
                        >
                            取消
                        </Button>
                        <Button
                            type="submit"
                            size="sm"
                            disabled={pending || content.trim().length === 0}
                        >
                            {pending ? (
                                <Loader2Icon
                                    className="animate-spin"
                                    aria-hidden
                                />
                            ) : null}
                            {pending ? '发布中…' : '发布批注'}
                        </Button>
                    </div>
                </FloatingPanelFooter>

                <p aria-live="polite" className="px-4 pb-3">
                    {message ? (
                        <span
                            id={errorId}
                            role="alert"
                            className={cn('text-xs text-danger')}
                        >
                            {message}
                        </span>
                    ) : null}
                </p>
            </form>
        </FloatingPanel>
    );
}
