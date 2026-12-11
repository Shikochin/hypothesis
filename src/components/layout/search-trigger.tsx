'use client';

import { SearchIcon } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

import { useDeferredComponent } from '@/lib/use-deferred-component';
import { cn } from '@/lib/utils';

const loadSearch = () =>
    import('@/features/search/components/search-dialog').then(
        (module) => module.SearchDialog,
    );

/**
 * Search entry point in the dock. ⌘K / Ctrl+K opens the dialog from any page;
 * the search itself runs in the browser against the build-time index.
 */
export function SearchTrigger({ className }: { className?: string }) {
    const [open, setOpen] = useState(false);
    const buttonRef = useRef<HTMLButtonElement>(null);
    const returnFocus = useRef<HTMLElement | null>(null);
    const {
        Component: SearchDialog,
        failed,
        retry,
    } = useDeferredComponent(loadSearch, open);
    const loading = open && !SearchDialog && !failed;

    const show = useCallback(() => {
        if (!open) {
            const active = document.activeElement;
            returnFocus.current =
                active instanceof HTMLElement && active !== document.body
                    ? active
                    : buttonRef.current;
        }
        if (failed) retry();
        setOpen(true);
    }, [failed, open, retry]);

    useEffect(() => {
        function onKeyDown(event: KeyboardEvent) {
            const isModifier = event.metaKey || event.ctrlKey;
            if (isModifier && event.key.toLowerCase() === 'k') {
                event.preventDefault();
                show();
            } else if (event.key === 'Escape' && open && !SearchDialog) {
                setOpen(false);
            }
        }
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [open, SearchDialog, show]);

    return (
        <>
            <button
                ref={buttonRef}
                type="button"
                onClick={show}
                aria-label="搜索文章"
                aria-haspopup="dialog"
                aria-busy={loading || undefined}
                title="搜索文章（⌘K）"
                className={cn(
                    'grid size-9 place-items-center rounded-full text-fg-subtle transition-colors',
                    'hover:bg-surface-muted hover:text-fg',
                    className,
                )}
            >
                <SearchIcon className="size-[1.05rem]" />
            </button>
            <span role="status" className="sr-only">
                {loading ? '正在加载搜索…' : null}
            </span>
            {open && failed ? (
                <span
                    role="alert"
                    className="absolute bottom-full mb-2 rounded-md bg-surface px-3 py-2 text-xs whitespace-nowrap"
                >
                    搜索加载失败，请再次打开。
                </span>
            ) : null}
            {SearchDialog ? (
                <SearchDialog
                    open={open}
                    onOpenChange={setOpen}
                    onCloseAutoFocus={(event) => {
                        event.preventDefault();
                        const previous = returnFocus.current;
                        (previous?.isConnected
                            ? previous
                            : buttonRef.current
                        )?.focus();
                    }}
                />
            ) : null}
        </>
    );
}
