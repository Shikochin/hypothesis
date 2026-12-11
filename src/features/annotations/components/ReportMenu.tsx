'use client';

import { FlagIcon } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import type { ReactElement } from 'react';

import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

import * as api from '../api/client';
import { useSession } from '../hooks/useSession';
import { REPORT_REASON_LABELS } from '../types';
import type { ReportReason, ReportTargetType } from '../types';

/** Local cap for the free-form explanation; the API stores it as-is. */
export const REPORT_DETAIL_MAX = 500;

const REASONS = Object.keys(REPORT_REASON_LABELS) as ReportReason[];

export type ReportMenuProps = {
    targetType: ReportTargetType;
    targetId: string;
    onSubmitted?: () => void;
    /** Custom trigger; receives the opener so cards can use an icon button. */
    trigger?: (open: () => void) => ReactElement;
    className?: string;
};

/**
 * Reason picker → `POST /api/reports`.
 *
 * Requires a signed-in reader: anonymous visitors get the login affordance
 * instead of a form that would certainly fail. One open report per reader per
 * target is enforced by the API (`409 conflict`), which is surfaced inline.
 */
export function ReportMenu({
    targetType,
    targetId,
    onSubmitted,
    trigger,
    className,
}: ReportMenuProps): ReactElement {
    const session = useSession();
    const [open, setOpen] = useState(false);
    const [reason, setReason] = useState<ReportReason | null>(null);
    const [detail, setDetail] = useState('');
    const [pending, setPending] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [submitted, setSubmitted] = useState(false);
    const [loginHref, setLoginHref] = useState(api.LOGIN_PATH);

    const titleId = useId();
    const descriptionId = useId();
    const reasonGroupName = useId();
    const detailId = useId();

    useEffect(() => {
        setLoginHref(api.buildLoginUrl());
    }, []);

    const reset = (): void => {
        setReason(null);
        setDetail('');
        setError(null);
        setSubmitted(false);
        setPending(false);
    };

    const handleOpenChange = (next: boolean): void => {
        setOpen(next);
        if (!next) reset();
    };

    const handleSubmit = async (): Promise<void> => {
        if (!reason || pending) return;
        setPending(true);
        setError(null);
        try {
            await api.reportContent({
                targetType,
                targetId,
                reason,
                detail: detail.trim() ? detail.trim() : null,
            });
            setSubmitted(true);
            onSubmitted?.();
        } catch (submitError) {
            setError(api.toErrorMessage(submitError));
        } finally {
            setPending(false);
        }
    };

    const targetLabel = targetType === 'annotation' ? '批注' : '回复';

    return (
        <Dialog open={open} onOpenChange={handleOpenChange}>
            {trigger ? (
                trigger(() => setOpen(true))
            ) : (
                <DialogTrigger asChild>
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className={className}
                        aria-label={`举报${targetLabel}`}
                        title={`举报${targetLabel}`}
                    >
                        <FlagIcon aria-hidden />
                    </Button>
                </DialogTrigger>
            )}

            <DialogContent
                aria-labelledby={titleId}
                aria-describedby={descriptionId}
            >
                <DialogHeader>
                    <DialogTitle id={titleId}>举报{targetLabel}</DialogTitle>
                    <DialogDescription id={descriptionId}>
                        举报会提交给站点管理员。请选择最符合的原因，恶意举报同样会被记录。
                    </DialogDescription>
                </DialogHeader>

                {!session.isAuthenticated ? (
                    <div className="space-y-4">
                        <p className="text-sm text-fg-muted">
                            登录 GitHub 后才能举报内容。
                        </p>
                        <p className="text-xs text-fg-subtle">
                            阅读不受影响，你仍然可以查看全部批注。
                        </p>
                        <DialogFooter>
                            <Button asChild size="sm">
                                <a href={loginHref}>登录后可举报</a>
                            </Button>
                        </DialogFooter>
                    </div>
                ) : submitted ? (
                    <div className="space-y-4">
                        <p className="text-sm text-fg-muted" role="status">
                            举报已提交，感谢你的反馈。管理员会在处理队列中看到它。
                        </p>
                        <DialogFooter>
                            <Button
                                type="button"
                                size="sm"
                                onClick={() => handleOpenChange(false)}
                            >
                                完成
                            </Button>
                        </DialogFooter>
                    </div>
                ) : (
                    <form
                        className="space-y-4"
                        onSubmit={(event) => {
                            event.preventDefault();
                            void handleSubmit();
                        }}
                    >
                        <fieldset className="space-y-2">
                            <legend className="text-xs font-medium text-fg-muted">
                                举报原因
                            </legend>
                            {REASONS.map((value) => (
                                <label
                                    key={value}
                                    className={cn(
                                        'flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm transition-colors',
                                        reason === value
                                            ? 'border-accent/60 bg-accent-soft/40 text-fg'
                                            : 'border-line text-fg-muted hover:border-line-strong hover:text-fg',
                                    )}
                                >
                                    <input
                                        type="radio"
                                        name={reasonGroupName}
                                        value={value}
                                        checked={reason === value}
                                        onChange={() => setReason(value)}
                                        className="size-3.5 accent-[var(--accent)]"
                                    />
                                    <span>{REPORT_REASON_LABELS[value]}</span>
                                </label>
                            ))}
                        </fieldset>

                        <div className="space-y-1.5">
                            <Label
                                htmlFor={detailId}
                                className="text-xs text-fg-muted"
                            >
                                补充说明（可选）
                            </Label>
                            <Textarea
                                id={detailId}
                                value={detail}
                                maxLength={REPORT_DETAIL_MAX}
                                onChange={(event) =>
                                    setDetail(
                                        event.target.value.slice(
                                            0,
                                            REPORT_DETAIL_MAX,
                                        ),
                                    )
                                }
                                placeholder="请描述具体问题，便于管理员判断。"
                                className="min-h-20 text-sm"
                            />
                            <p className="text-right text-[0.7rem] text-fg-subtle">
                                {detail.length}/{REPORT_DETAIL_MAX}
                            </p>
                        </div>

                        {error ? (
                            <p className="text-xs text-danger" role="alert">
                                {error}
                            </p>
                        ) : null}

                        <DialogFooter>
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => handleOpenChange(false)}
                            >
                                取消
                            </Button>
                            <Button
                                type="submit"
                                size="sm"
                                variant="danger"
                                disabled={!reason || pending}
                            >
                                {pending ? '提交中…' : '提交举报'}
                            </Button>
                        </DialogFooter>
                    </form>
                )}
            </DialogContent>
        </Dialog>
    );
}
