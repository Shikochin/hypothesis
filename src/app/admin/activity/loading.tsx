import { Skeleton } from "@/components/ui/skeleton";

export default function AdminActivityLoading() {
  return (
    <div className="flex flex-col gap-4" role="status" aria-busy="true">
      <span className="sr-only">正在载入审计日志…</span>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-8 w-24" />
        <Skeleton className="h-4 w-full max-w-2xl" />
      </div>
      <Skeleton className="h-[30rem] w-full rounded-lg" />
    </div>
  );
}
