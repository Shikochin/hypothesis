"use client";

import { SearchIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { cn } from "@/lib/utils";

/**
 * Search entry point. Registers ⌘K / Ctrl+K so search is one keystroke away on
 * any page, and routes to the static search page.
 */
export function SearchTrigger({ className }: { className?: string }) {
  const router = useRouter();

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const isModifier = event.metaKey || event.ctrlKey;
      if (isModifier && event.key.toLowerCase() === "k") {
        event.preventDefault();
        router.push("/search");
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [router]);

  return (
    <button
      type="button"
      onClick={() => router.push("/search")}
      aria-label="搜索文章"
      title="搜索文章（⌘K）"
      className={cn(
        "grid size-9 place-items-center rounded-full text-fg-subtle transition-colors",
        "hover:bg-surface-muted hover:text-fg",
        className,
      )}
    >
      <SearchIcon className="size-[1.05rem]" />
    </button>
  );
}
