'use client';

import { siteConfig } from '@/content/generated/site';
import { useDeferredComponent } from '@/lib/use-deferred-component';
import { useNearViewport } from '@/lib/use-near-viewport';

const loadActivity = () =>
    import('./github-activity').then((module) => module.GitHubActivity);

export function GitHubActivitySection() {
    const { ref, near } = useNearViewport();
    const { Component: Activity } = useDeferredComponent(loadActivity, near);

    if (!siteConfig.author.socials.github) return null;

    return <div ref={ref}>{Activity ? <Activity /> : null}</div>;
}
