'use client';

import type { ReactNode } from 'react';

import type { GitHubRepoRef } from '@/lib/github-repo';
import { useDeferredComponent } from '@/lib/use-deferred-component';
import { useNearViewport } from '@/lib/use-near-viewport';

const loadRepoFacts = () =>
    import('./repo-facts').then((module) => module.RepoFacts);

export function RepoFactsSection({
    repository,
    children,
}: {
    repository: GitHubRepoRef;
    children: ReactNode;
}) {
    const { ref, near } = useNearViewport();
    const { Component: RepoFacts, failed } = useDeferredComponent(
        loadRepoFacts,
        near,
    );

    return (
        <div ref={ref}>
            {RepoFacts ? (
                <RepoFacts repository={repository} placeholder={children} />
            ) : failed ? null : (
                children
            )}
        </div>
    );
}
