/**
 * Rendered instead of the dashboard when the viewer may not see it.
 *
 * The layout returns this before rendering `children`, so a signed-out or
 * non-admin visitor never receives a page that contains counts, rows or any
 * other community data.
 */

import Link from '@/components/layout/link';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
    ADMIN_SIGN_IN_PATH,
    type AdminAccess,
} from '@/features/dashboard/lib/admin-context';

export type DeniedAccess = Exclude<AdminAccess, { status: 'ok' }>;

export function AdminAccessNotice({ access }: { access: DeniedAccess }) {
    if (access.status === 'anonymous') {
        return (
            <Wrapper>
                <Card variant="solid" padding="lg" className="max-w-md gap-3">
                    <p className="text-[0.72rem] font-medium uppercase tracking-[0.14em] text-fg-subtle">
                        社区管理
                    </p>
                    <h1 className="text-[1.35rem] font-semibold tracking-tight text-fg">
                        需要登录
                    </h1>
                    <p className="text-[0.85rem] leading-relaxed text-fg-muted">
                        社区管理台仅对管理员开放。请使用已加入管理员名单的
                        GitHub 账号登录后重试。
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                        <Button asChild>
                            <Link href={ADMIN_SIGN_IN_PATH}>
                                使用 GitHub 登录
                            </Link>
                        </Button>
                        <Button variant="ghost" asChild>
                            <Link href="/">返回站点</Link>
                        </Button>
                    </div>
                </Card>
            </Wrapper>
        );
    }

    if (access.status === 'forbidden') {
        return (
            <Wrapper>
                <Card variant="solid" padding="lg" className="max-w-md gap-3">
                    <p className="text-[0.72rem] font-medium uppercase tracking-[0.14em] text-fg-subtle">
                        社区管理
                    </p>
                    <h1 className="text-[1.35rem] font-semibold tracking-tight text-fg">
                        无权访问
                    </h1>
                    <p className="text-[0.85rem] leading-relaxed text-fg-muted">
                        当前账号（@{access.viewer.username}
                        ）没有社区管理权限。如果你认为这是配置错误，请联系站点维护者。
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                        <Button asChild>
                            <Link href="/">返回站点</Link>
                        </Button>
                    </div>
                </Card>
            </Wrapper>
        );
    }

    return (
        <Wrapper>
            <Card
                variant="solid"
                padding="lg"
                className="max-w-xl gap-3"
                role="alert"
            >
                <p className="text-[0.72rem] font-medium uppercase tracking-[0.14em] text-danger">
                    社区管理
                </p>
                <h1 className="text-[1.35rem] font-semibold tracking-tight text-fg">
                    数据暂不可用
                </h1>
                <p className="text-[0.85rem] leading-relaxed text-fg-muted">
                    {access.message}
                </p>
                <p className="text-[0.8rem] leading-relaxed text-fg-subtle">
                    本地开发请通过 `pnpm dev` 访问（它会代理 Cloudflare
                    绑定）；线上请检查 Worker 的 D1 绑定与迁移状态。
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Button variant="secondary" asChild>
                        <Link href="/">返回站点</Link>
                    </Button>
                </div>
            </Card>
        </Wrapper>
    );
}

function Wrapper({ children }: { children: React.ReactNode }) {
    return (
        <div className="mx-auto grid min-h-[80dvh] w-full max-w-6xl place-items-center px-4 py-10">
            {children}
        </div>
    );
}
