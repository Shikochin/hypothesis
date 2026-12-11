'use client';

/**
 * Last-resort error boundary for the dashboard.
 *
 * Expected failures (a missing binding, a broken query) are handled inside each
 * page with an explicit error card; this catches the unexpected and offers a
 * retry instead of a stack trace.
 */
import { useEffect } from 'react';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

export default function AdminError({
    error,
    reset,
}: {
    error: Error & { digest?: string };
    reset: () => void;
}) {
    useEffect(() => {
        console.error(`[dashboard] unhandled render error: ${error.message}`);
    }, [error]);

    return (
        <Card
            variant="solid"
            padding="lg"
            className="gap-3 border-danger/30"
            role="alert"
        >
            <p className="text-[0.72rem] font-medium uppercase tracking-[0.14em] text-danger">
                社区管理
            </p>
            <h1 className="text-[1.3rem] font-semibold tracking-tight text-fg">
                页面渲染失败
            </h1>
            <p className="max-w-2xl text-[0.85rem] leading-relaxed text-fg-muted">
                发生了未预期的错误，详情已记录到服务端日志。可以重试一次；如果持续失败，请检查
                D1 绑定与迁移状态。
            </p>
            {error.digest !== undefined ? (
                <p className="text-[0.75rem] text-fg-subtle">
                    错误编号：{error.digest}
                </p>
            ) : null}
            <div className="mt-1">
                <Button variant="secondary" size="sm" onClick={reset}>
                    重试
                </Button>
            </div>
        </Card>
    );
}
