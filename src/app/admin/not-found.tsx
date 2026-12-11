import Link from '@/components/layout/link';

import { FileQuestionIcon } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

/**
 * Admin-scoped 404. Reached when a moderation route is given an id that does not
 * exist (or is not an id at all), so the escape route points back into the queue
 * instead of the public site.
 */
export default function AdminNotFound() {
    return (
        <Card variant="solid" padding="lg" className="gap-4">
            <span className="grid size-10 place-items-center rounded-full bg-surface-muted text-fg-subtle">
                <FileQuestionIcon
                    className="size-[1.15rem]"
                    aria-hidden="true"
                />
            </span>
            <div className="space-y-2">
                <p className="text-[0.72rem] font-medium uppercase tracking-[0.14em] text-fg-subtle">
                    社区管理
                </p>
                <h1 className="text-[1.3rem] font-semibold tracking-tight text-fg">
                    找不到这条记录
                </h1>
                <p className="max-w-2xl text-[0.85rem] leading-relaxed text-fg-muted">
                    这条记录可能已经被删除，或者链接里的 ID 不完整。深链接只接受
                    D1 中存在的批注 ID ——
                    从批注列表或概览页的最近动态进入，就不会走错。
                </p>
            </div>
            <div className="flex flex-wrap gap-2">
                <Button asChild>
                    <Link href="/admin/annotations">返回批注列表</Link>
                </Button>
                <Button variant="ghost" asChild>
                    <Link href="/admin">返回概览</Link>
                </Button>
            </div>
        </Card>
    );
}
