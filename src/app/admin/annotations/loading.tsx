import { Skeleton } from "@/components/ui/skeleton";

export default function AdminAnnotationsLoading() {
  return (
    <div className="flex flex-col gap-4" role="status" aria-busy="true">
      <span className="sr-only">正在载入批注列表…</span>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-8 w-24" />
        <Skeleton className="h-4 w-full max-w-2xl" />
      </div>
      <Skeleton className="h-[4.5rem] w-full rounded-lg" />
      <Skeleton className="h-[28rem] w-full rounded-lg" />
    </div>
  );
}
