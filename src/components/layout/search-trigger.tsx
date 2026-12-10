"use client";

import { SearchIcon } from "lucide-react";
import { useEffect, useState } from "react";

import { SearchDialog } from "@/features/search/components/search-dialog";
import { cn } from "@/lib/utils";

/**
 * Search entry point in the dock. ⌘K / Ctrl+K opens the dialog from any page;
 * the search itself runs in the browser against the build-time index.
 */
export function SearchTrigger({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const isModifier = event.metaKey || event.ctrlKey;
      if (isModifier && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(true);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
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
      <SearchDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
