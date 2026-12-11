import { Skeleton } from '@/components/ui/skeleton';

/**
 * Overview skeleton. Rendered by the App Router while the D1 counts load, so the
 * layout (breadcrumb, dock) stays stable and nothing flashes.
 */
export default function AdminOverviewLoading() {
    return (
        <div className="flex flex-col gap-6" role="status" aria-busy="true">
            <span className="sr-only">正在载入社区概览…</span>
            <Skeleton className="h-8 w-32" />
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {Array.from({ length: 4 }, (_, index) => (
                    <Skeleton
                        key={index}
                        className="h-[7.5rem] w-full rounded-lg"
                    />
                ))}
            </div>
            <div className="grid gap-4 xl:grid-cols-2">
                {Array.from({ length: 2 }, (_, index) => (
                    <Skeleton key={index} className="h-64 w-full rounded-lg" />
                ))}
            </div>
        </div>
    );
}
