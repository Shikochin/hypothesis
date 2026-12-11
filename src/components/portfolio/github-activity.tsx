'use client';

import { useEffect, useState } from 'react';

import { GitHubCalendar } from '@/components/portfolio/github-calendar';
import { SectionHeading } from '@/components/portfolio/section-heading';
import { siteConfig } from '@/content/generated/site';
import type { GitHubActivity as Activity } from '@/content/types';
import {
    fetchActivity,
    readCachedActivity,
    writeCachedActivity,
} from '@/lib/github-activity';

function summarise(days: Array<{ count: number }>) {
    let longest = 0;
    let streak = 0;
    let active = 0;
    let busiest = 0;
    for (const day of days) {
        if (day.count === 0) {
            streak = 0;
            continue;
        }
        active += 1;
        streak += 1;
        longest = Math.max(longest, streak);
        busiest = Math.max(busiest, day.count);
    }
    return { longest, active, busiest };
}

/**
 * Contribution calendar and headline numbers for the GitHub profile in
 * `site.author.socials.github`.
 *
 * Read at runtime: `/api/github/activity` keeps the token on the Worker and
 * caches for an hour, the browser keeps the payload in `localStorage` for the
 * same hour and re-syncs once it expires. Nothing about this section is baked
 * into the build, so a star or a contribution shows up after the next sync
 * without a deploy.
 */
export function GitHubActivity() {
    const profile = siteConfig.author.socials.github;
    const [activity, setActivity] = useState<Activity | null>(null);

    useEffect(() => {
        if (!profile) return undefined;

        const cached = readCachedActivity();
        if (cached) setActivity(cached.activity);
        if (cached && !cached.stale) return undefined;

        const controller = new AbortController();
        let cancelled = false;
        fetchActivity(controller.signal)
            .then((next) => {
                if (cancelled) return;
                setActivity(next);
                writeCachedActivity(next);
            })
            .catch(() => {
                // Keep the stale copy when there is one; otherwise the section hides.
            });

        return () => {
            cancelled = true;
            controller.abort();
        };
    }, [profile]);

    if (!profile || !activity || activity.days.length === 0) return null;

    const stats = summarise(activity.days);
    const items = [
        { label: '最长连续', value: `${stats.longest} 天` },
        { label: '活跃天数', value: `${stats.active}` },
        { label: '单日最多', value: `${stats.busiest}` },
        { label: '总贡献', value: `${activity.total}` },
    ];

    return (
        <section className="mt-16">
            <SectionHeading
                eyebrow="GitHub"
                title="活跃度"
                action={{ href: profile, label: 'View Profile' }}
            />

            <dl className="grid grid-cols-2 gap-6 sm:grid-cols-4">
                {items.map((item) => (
                    <div key={item.label}>
                        <dt className="text-xs text-fg-subtle">{item.label}</dt>
                        <dd className="mt-2 text-2xl font-semibold tracking-tight text-fg">
                            {item.value}
                        </dd>
                    </div>
                ))}
            </dl>

            <GitHubCalendar
                days={activity.days}
                repos={activity.repos}
                login={activity.login}
                total={activity.total}
            />
        </section>
    );
}
