"use client";

/**
 * URL-driven filter bar.
 *
 * The URL is the state: submitting rewrites the query string (and drops the page
 * number), so every filtered view is shareable and the server component keeps
 * owning the data. Native `<select>`/`<input>` controls are used so the form also
 * works before hydration (it degrades to a GET round-trip).
 */

import { useRouter } from "next/navigation";
import { useEffect, useId, useState, useTransition } from "react";

import { RotateCcwIcon, SearchIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type FilterField =
  | {
      kind: "search";
      name: string;
      label: string;
      value: string;
      placeholder?: string;
    }
  | {
      kind: "select";
      name: string;
      label: string;
      value: string;
      placeholder?: string;
      options: ReadonlyArray<{ value: string; label: string }>;
    };

const SELECT_CLASS =
  "h-9 w-full rounded-md border border-line bg-surface/80 px-2.5 text-[0.82rem] text-fg " +
  "transition-[border-color,background-color] duration-150 hover:border-line-strong " +
  "focus:border-accent/60 focus:bg-surface disabled:cursor-not-allowed disabled:opacity-50";

function initialValues(fields: readonly FilterField[]): Record<string, string> {
  const values: Record<string, string> = {};
  for (const field of fields) values[field.name] = field.value;
  return values;
}

function signature(fields: readonly FilterField[]): string {
  return fields.map((field) => `${field.name}=${field.value}`).join("|");
}

export function FilterBar({
  basePath,
  fields,
  submitLabel = "筛选",
  resetLabel = "重置",
  className,
}: {
  /** Route the form submits to, e.g. `/admin/annotations`. */
  basePath: string;
  fields: readonly FilterField[];
  submitLabel?: string;
  resetLabel?: string;
  className?: string;
}) {
  const router = useRouter();
  const formId = useId();
  const [pending, startTransition] = useTransition();
  const [values, setValues] = useState<Record<string, string>>(() => initialValues(fields));
  const currentSignature = signature(fields);

  // The server re-renders this bar with new values after a navigation; keep the
  // controlled inputs in sync with what the URL actually says.
  useEffect(() => {
    setValues(initialValues(fields));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentSignature]);

  function navigate(search: string) {
    const target = search === "" ? basePath : `${basePath}?${search}`;
    startTransition(() => {
      router.push(target, { scroll: false });
    });
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const search = new URLSearchParams();
    for (const field of fields) {
      const value = (values[field.name] ?? "").trim();
      if (value !== "") search.set(field.name, value);
    }
    navigate(search.toString());
  }

  function handleReset() {
    setValues(initialValues(fields.map((field) => ({ ...field, value: "" }))));
    navigate("");
  }

  return (
    <Card variant="solid" padding="sm" className={cn("gap-0", className)}>
      <form
        id={formId}
        method="get"
        action={basePath}
        onSubmit={handleSubmit}
        className="flex flex-col gap-3 lg:flex-row lg:items-end"
        aria-busy={pending}
      >
        <div className="grid flex-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {fields.map((field) => {
            const fieldId = `${formId}-${field.name}`;
            const value = values[field.name] ?? "";
            if (field.kind === "select") {
              return (
                <div key={field.name} className="flex flex-col gap-1.5">
                  <label
                    htmlFor={fieldId}
                    className="text-[0.72rem] font-medium tracking-wide text-fg-subtle"
                  >
                    {field.label}
                  </label>
                  <select
                    id={fieldId}
                    name={field.name}
                    className={SELECT_CLASS}
                    value={value}
                    onChange={(event) =>
                      setValues((previous) => ({ ...previous, [field.name]: event.target.value }))
                    }
                  >
                    <option value="">{field.placeholder ?? "全部"}</option>
                    {field.options.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
              );
            }
            return (
              <div key={field.name} className="flex flex-col gap-1.5">
                <label
                  htmlFor={fieldId}
                  className="text-[0.72rem] font-medium tracking-wide text-fg-subtle"
                >
                  {field.label}
                </label>
                <div className="relative">
                  <SearchIcon
                    className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-fg-subtle"
                    aria-hidden="true"
                  />
                  <Input
                    id={fieldId}
                    name={field.name}
                    type="search"
                    value={value}
                    placeholder={field.placeholder}
                    className="h-9 pl-8 text-[0.82rem]"
                    onChange={(event) =>
                      setValues((previous) => ({ ...previous, [field.name]: event.target.value }))
                    }
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <Button type="submit" size="sm" disabled={pending}>
            {pending ? "筛选中…" : submitLabel}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={handleReset}
            disabled={pending}
            className="gap-1.5"
          >
            <RotateCcwIcon className="size-3.5" />
            {resetLabel}
          </Button>
        </div>
      </form>
      <p aria-live="polite" className="sr-only">
        {pending ? "正在应用筛选条件" : ""}
      </p>
    </Card>
  );
}
