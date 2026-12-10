/**
 * Page heading for every dashboard route: title, one-line explanation, actions.
 * The top bar only carries the breadcrumb, so the title appears exactly once.
 */

import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export function PageHeading({
  title,
  description,
  actions,
  className,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between",
        className,
      )}
    >
      <div className="flex min-w-0 flex-col gap-1.5">
        <h1 className="text-[1.6rem] font-semibold leading-tight tracking-tight text-fg">
          {title}
        </h1>
        {description !== undefined ? (
          <p className="max-w-2xl text-[0.85rem] leading-relaxed text-fg-muted">{description}</p>
        ) : null}
      </div>
      {actions !== undefined ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </div>
  );
}
