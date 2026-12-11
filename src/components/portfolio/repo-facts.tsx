'use client';

import { ScaleIcon, StarIcon } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';

import { formatNumber } from '@/lib/format';
import {
    fetchRepoStats,
    readCachedRepoStats,
    writeCachedRepoStats,
    type GitHubRepoRef,
    type RepoStats,
} from '@/lib/github-repo';

/**
 * License and star count of a GitHub repository, loaded on the client.
 *
 * The server HTML and the loading state carry only a placeholder. The real row
 * replaces it when GitHub answers, and a failed request leaves the card without
 * the row at all — never a number the page did not receive, and never a
 * placeholder that keeps pulsing.
 */
export function RepoFacts({
    repository,
    placeholder,
}: {
    repository: GitHubRepoRef;
    placeholder: ReactNode;
}) {
    const [result, setResult] = useState<{
        status: 'loading' | 'ready' | 'failed';
        stats: RepoStats | null;
    }>({
        status: 'loading',
        stats: null,
    });

    useEffect(() => {
        const cached = readCachedRepoStats(repository);
        if (cached !== null) {
            setResult({ status: 'ready', stats: cached });
            return undefined;
        }

        const controller = new AbortController();
        let active = true;
        fetchRepoStats(repository, controller.signal)
            .then((stats) => {
                if (!active) return;
                writeCachedRepoStats(repository, stats);
                setResult({ status: 'ready', stats });
            })
            .catch(() => {
                // Rate limited, offline, private or renamed: the card stays without the row.
                if (active) setResult({ status: 'failed', stats: null });
            });
        return () => {
            active = false;
            controller.abort();
        };
    }, [repository]);

    if (result.status === 'failed') return null;
    if (result.stats === null) return placeholder;
    const stats = result.stats;

    return (
        <dl className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line pt-3 text-[0.72rem] text-fg-subtle">
            {stats.license ? (
                <div className="flex items-center gap-1">
                    <dt className="sr-only">许可证</dt>
                    <ScaleIcon className="size-3.5" aria-hidden="true" />
                    <dd>{stats.license}</dd>
                </div>
            ) : null}
            <div className="flex items-center gap-1">
                <dt className="sr-only">GitHub 星标数</dt>
                <StarIcon className="size-3.5" aria-hidden="true" />
                <dd className="tabular-nums">{formatNumber(stats.stars)}</dd>
            </div>
        </dl>
    );
}
