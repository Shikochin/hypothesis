'use client';

/**
 * URL-driven filter bar.
 *
 * The URL is the state: every change rewrites the query string (and drops the
 * page number), so every filtered view is shareable and the server component
 * keeps owning the data. There is no submit button — a select applies as soon
 * as it changes, and a search field applies `debounceMs` after the last
 * keystroke. `router.replace` is used on purpose: filtering should not fill the
 * history with one entry per change.
 *
 * Native `<select>`/`<input>` controls inside a GET form, so before hydration
 * (or without JavaScript) Enter still degrades to a plain round-trip.
 */

import { useRouter } from 'next/navigation';
import {
    useCallback,
    useEffect,
    useId,
    useRef,
    useState,
    useTransition,
} from 'react';

import { RotateCcwIcon, SearchIcon } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { MAX_QUERY_LENGTH } from '@/features/dashboard/lib/query';
import { cn } from '@/lib/utils';

export type FilterField =
    | {
          kind: 'search';
          name: string;
          label: string;
          value: string;
          placeholder?: string;
      }
    | {
          kind: 'select';
          name: string;
          label: string;
          value: string;
          placeholder?: string;
          options: ReadonlyArray<{ value: string; label: string }>;
      };

/** Quiet enough to feel instant, long enough to collapse a burst of keystrokes. */
const DEFAULT_DEBOUNCE_MS = 50;

const SELECT_CLASS =
    'h-9 w-full rounded-md border border-line bg-surface/80 px-2.5 text-[0.82rem] text-fg ' +
    'transition-[border-color,background-color] duration-150 hover:border-line-strong ' +
    'focus:border-accent/60 focus:bg-surface disabled:cursor-not-allowed disabled:opacity-50';

function initialValues(fields: readonly FilterField[]): Record<string, string> {
    const values: Record<string, string> = {};
    for (const field of fields) values[field.name] = field.value;
    return values;
}

function signature(fields: readonly FilterField[]): string {
    return fields.map((field) => `${field.name}=${field.value}`).join('|');
}

function toSearch(
    fields: readonly FilterField[],
    values: Record<string, string>,
): string {
    const search = new URLSearchParams();
    for (const field of fields) {
        const value = (values[field.name] ?? '').trim();
        if (value !== '') search.set(field.name, value);
    }
    return search.toString();
}

export function FilterBar({
    basePath,
    fields,
    resetLabel = '重置',
    debounceMs = DEFAULT_DEBOUNCE_MS,
    className,
}: {
    /** Route the form points at, e.g. `/admin/annotations`. */
    basePath: string;
    fields: readonly FilterField[];
    /** Label of the reset control; pass `null` for a bar that is only a search field. */
    resetLabel?: string | null;
    /** How long typing must pause before a search field applies. */
    debounceMs?: number;
    className?: string;
}) {
    const router = useRouter();
    const formId = useId();
    const [pending, startTransition] = useTransition();
    const [values, setValues] = useState<Record<string, string>>(() =>
        initialValues(fields),
    );
    // An IME composition (pinyin, Japanese) is not a search yet: wait for it to end.
    const [composing, setComposing] = useState(false);
    const searchRef = useRef<HTMLInputElement>(null);
    /** `fields` is a fresh array on every server render; the effects read it through a ref. */
    const fieldsRef = useRef(fields);
    fieldsRef.current = fields;
    /** What the URL holds right now, and the last query this bar asked for. */
    const committed = useRef(toSearch(fields, initialValues(fields)));
    const requested = useRef(committed.current);
    const currentSignature = signature(fields);

    const navigate = useCallback(
        (search: string) => {
            if (search === committed.current) return;
            committed.current = search;
            requested.current = search;
            const target = search === '' ? basePath : `${basePath}?${search}`;
            startTransition(() => {
                router.replace(target, { scroll: false });
            });
        },
        [basePath, router],
    );

    // The server re-renders this bar with new values after a navigation; keep the
    // controlled inputs in sync with what the URL actually says. A response to an
    // earlier keystroke can land after the user has typed on, so a search field is
    // never overwritten while it has focus.
    useEffect(() => {
        const next = initialValues(fieldsRef.current);
        const search = toSearch(fieldsRef.current, next);
        committed.current = search;
        if (search === requested.current) return;
        requested.current = search;
        const typing =
            searchRef.current !== null &&
            document.activeElement === searchRef.current;
        setValues((previous) => {
            if (!typing) return next;
            const merged = { ...next };
            for (const field of fieldsRef.current) {
                if (field.kind === 'search')
                    merged[field.name] = previous[field.name] ?? '';
            }
            return merged;
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentSignature]);

    useEffect(() => {
        if (composing) return;
        const search = toSearch(fieldsRef.current, values);
        if (search === committed.current) return;
        const timer = setTimeout(() => navigate(search), debounceMs);
        return () => clearTimeout(timer);
    }, [composing, debounceMs, navigate, values]);

    function handleReset() {
        setValues(
            initialValues(fields.map((field) => ({ ...field, value: '' }))),
        );
        navigate('');
    }

    return (
        <Card variant="solid" padding="sm" className={cn('gap-0', className)}>
            <form
                id={formId}
                method="get"
                action={basePath}
                onSubmit={(event) => {
                    event.preventDefault();
                    navigate(toSearch(fields, values));
                }}
                className="flex flex-col gap-3 lg:flex-row lg:items-end"
                aria-busy={pending}
            >
                <div className="grid flex-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {fields.map((field) => {
                        const fieldId = `${formId}-${field.name}`;
                        const value = values[field.name] ?? '';
                        if (field.kind === 'select') {
                            return (
                                <div
                                    key={field.name}
                                    className="flex flex-col gap-1.5"
                                >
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
                                        onChange={(event) => {
                                            const next = {
                                                ...values,
                                                [field.name]:
                                                    event.target.value,
                                            };
                                            setValues(next);
                                            navigate(toSearch(fields, next));
                                        }}
                                    >
                                        <option value="">
                                            {field.placeholder ?? '全部'}
                                        </option>
                                        {field.options.map((option) => (
                                            <option
                                                key={option.value}
                                                value={option.value}
                                            >
                                                {option.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            );
                        }
                        return (
                            <div
                                key={field.name}
                                className="flex flex-col gap-1.5"
                            >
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
                                        ref={searchRef}
                                        id={fieldId}
                                        name={field.name}
                                        type="search"
                                        value={value}
                                        placeholder={field.placeholder}
                                        maxLength={MAX_QUERY_LENGTH}
                                        className="h-9 pl-8 text-[0.82rem]"
                                        onChange={(event) =>
                                            setValues((previous) => ({
                                                ...previous,
                                                [field.name]:
                                                    event.target.value,
                                            }))
                                        }
                                        onCompositionStart={() =>
                                            setComposing(true)
                                        }
                                        onCompositionEnd={(event) => {
                                            // Read the value now: `currentTarget` is gone once the
                                            // state updater runs.
                                            const composed =
                                                event.currentTarget.value;
                                            setComposing(false);
                                            setValues((previous) => ({
                                                ...previous,
                                                [field.name]: composed,
                                            }));
                                        }}
                                    />
                                </div>
                            </div>
                        );
                    })}
                </div>

                {resetLabel === undefined || resetLabel === null ? null : (
                    <div className="flex items-center gap-2">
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
                )}
            </form>
            <p aria-live="polite" className="sr-only">
                {pending ? '正在应用筛选条件' : ''}
            </p>
        </Card>
    );
}
