'use client';

import { ImagePlusIcon, Loader2Icon, SendIcon } from 'lucide-react';
import { useCallback, useId, useRef, useState } from 'react';
import type { KeyboardEvent, ReactElement } from 'react';

import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

import type { ReplyResult } from '../hooks/useAnnotationThreads';
import { uploadImage } from '@/features/media/api';
import { ANNOTATION_LIMITS } from '../types';

export type CommentComposerProps = {
    onSubmit: (content: string) => Promise<ReplyResult>;
    onCancel?: () => void;
    autoFocus?: boolean;
    submitLabel?: string;
    placeholder?: string;
    compact?: boolean;
    className?: string;
};

/**
 * Reply box with a live length counter and client-side validation.
 * The text is kept on failure so a rate limit never costs the reader their words.
 */
export function CommentComposer({
    onSubmit,
    onCancel,
    autoFocus = false,
    submitLabel = '发布回复',
    placeholder = '写下你的回复…',
    compact = false,
    className,
}: CommentComposerProps): ReactElement {
    const [content, setContent] = useState('');
    const [pending, setPending] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const fieldId = useId();
    const counterId = useId();
    const errorId = useId();
    const textareaRef = useRef<HTMLTextAreaElement | null>(null);
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    const submit = useCallback(async () => {
        if (pending) return;
        const trimmed = content.trim();
        if (trimmed.length < ANNOTATION_LIMITS.contentMin) {
            setError('请输入内容后再提交。');
            textareaRef.current?.focus();
            return;
        }
        if (trimmed.length > ANNOTATION_LIMITS.contentMax) {
            setError(`最多 ${ANNOTATION_LIMITS.contentMax} 个字符。`);
            textareaRef.current?.focus();
            return;
        }

        setPending(true);
        setError(null);
        const result = await onSubmit(trimmed);
        setPending(false);
        if (!result.ok) {
            setError(result.message);
            return;
        }
        setContent('');
    }, [content, onSubmit, pending]);

    const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
        if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
            event.preventDefault();
            void submit();
        }
        if (event.key === 'Escape' && onCancel) {
            event.preventDefault();
            onCancel();
        }
    };

    const attachImage = useCallback(
        async (file: File) => {
            if (uploading) return;
            setUploading(true);
            setError(null);
            try {
                const url = await uploadImage(file);
                setContent((current) => {
                    const prefix =
                        current.length === 0 || current.endsWith('\n')
                            ? ''
                            : '\n';
                    return `${current}${prefix}![图片](${url})`;
                });
            } catch (cause) {
                setError(
                    cause instanceof Error ? cause.message : '图片上传失败',
                );
            } finally {
                setUploading(false);
            }
        },
        [uploading],
    );

    const overLimit = content.length > ANNOTATION_LIMITS.contentMax;

    return (
        <form
            className={cn('space-y-2', className)}
            onSubmit={(event) => {
                event.preventDefault();
                void submit();
            }}
        >
            <label htmlFor={fieldId} className="sr-only">
                {placeholder}
            </label>
            <Textarea
                id={fieldId}
                ref={textareaRef}
                value={content}
                autoFocus={autoFocus}
                onChange={(event) => {
                    setContent(event.target.value);
                    if (error) setError(null);
                }}
                onKeyDown={onKeyDown}
                onPaste={(event) => {
                    const file = Array.from(event.clipboardData.files)[0];
                    if (!file || !file.type.startsWith('image/')) return;
                    event.preventDefault();
                    void attachImage(file);
                }}
                placeholder={placeholder}
                aria-invalid={error ? true : undefined}
                aria-describedby={`${counterId}${error ? ` ${errorId}` : ''}`}
                className={cn(
                    compact ? 'min-h-16 text-sm' : 'min-h-24 text-sm',
                )}
                maxLength={ANNOTATION_LIMITS.contentMax}
            />

            <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                        className="hidden"
                        onChange={(event) => {
                            const file = event.target.files?.[0];
                            event.target.value = '';
                            if (file) void attachImage(file);
                        }}
                    />
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label="插入图片"
                        title="插入图片"
                        disabled={uploading || pending}
                        onClick={() => fileInputRef.current?.click()}
                    >
                        {uploading ? (
                            <Loader2Icon className="animate-spin" aria-hidden />
                        ) : (
                            <ImagePlusIcon aria-hidden />
                        )}
                    </Button>
                    <p
                        id={counterId}
                        className={cn(
                            'text-[0.7rem] tabular-nums',
                            overLimit ? 'text-danger' : 'text-fg-subtle',
                        )}
                    >
                        {content.length}/{ANNOTATION_LIMITS.contentMax}
                    </p>
                </div>
                <div className="flex items-center gap-1.5">
                    {onCancel ? (
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={onCancel}
                        >
                            取消
                        </Button>
                    ) : null}
                    <Button
                        type="submit"
                        size="sm"
                        disabled={pending || content.trim().length === 0}
                    >
                        {pending ? (
                            <Loader2Icon className="animate-spin" aria-hidden />
                        ) : (
                            <SendIcon aria-hidden />
                        )}
                        {pending ? '发布中…' : submitLabel}
                    </Button>
                </div>
            </div>

            {error ? (
                <p id={errorId} role="alert" className="text-xs text-danger">
                    {error}
                </p>
            ) : null}
        </form>
    );
}
