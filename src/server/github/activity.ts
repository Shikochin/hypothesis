/**
 * GitHub contribution calendar, read at request time by `/api/github/activity`.
 *
 * The token stays on the server (Worker secret `GITHUB_TOKEN`), the route sets
 * an hour of shared caching, and the browser caches the payload for the same
 * hour — so one GitHub query serves every visitor of a window instead of one
 * query per build.
 */

import type { GitHubActivity } from '@/content/types';

const QUERY = `query ($login: String!) {
  user(login: $login) {
    contributionsCollection {
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
          }
        }
      }
    }
    repositories(first: 100, orderBy: { field: CREATED_AT, direction: DESC }) {
      nodes {
        name
        createdAt
      }
    }
  }
}`;

type CalendarResponse = {
    data?: {
        user?: {
            contributionsCollection?: {
                contributionCalendar?: {
                    totalContributions: number;
                    weeks: Array<{
                        contributionDays: Array<{
                            date: string;
                            contributionCount: number;
                        }>;
                    }>;
                };
            };
            repositories?: {
                nodes: Array<{ name: string; createdAt: string }>;
            };
        };
    };
};

/** `https://github.com/Shikochin` → `Shikochin`; anything else → null. */
export function loginFromProfileUrl(url: string | undefined): string | null {
    if (!url) return null;
    try {
        const parsed = new URL(url);
        if (parsed.hostname.toLowerCase() !== 'github.com') return null;
        const login = parsed.pathname
            .replace(/\/+$/, '')
            .split('/')
            .filter(Boolean)
            .pop();
        return login && /^[A-Za-z0-9-]+$/.test(login) ? login : null;
    } catch {
        return null;
    }
}

/** Pure response → DTO mapping, exported so it can be tested without network. */
export function parseActivityResponse(
    payload: unknown,
    login: string,
): GitHubActivity {
    const calendar = (payload as CalendarResponse | null)?.data?.user
        ?.contributionsCollection?.contributionCalendar;
    if (!calendar)
        throw new Error(
            `GitHub returned no contribution calendar for ${login}`,
        );

    const days = calendar.weeks.flatMap((week) =>
        week.contributionDays.map((day) => ({
            date: day.date,
            count: day.contributionCount,
        })),
    );
    const first = days[0]?.date ?? '';
    const last = days[days.length - 1]?.date ?? '';
    const repos = (
        (payload as CalendarResponse).data?.user?.repositories?.nodes ?? []
    )
        .map((node) => ({ date: node.createdAt.slice(0, 10), name: node.name }))
        .filter((repo) => repo.date >= first && repo.date <= last);

    return { login, total: calendar.totalContributions, days, repos };
}

/** Throws when GitHub rejects the token or has no calendar for the login. */
export async function fetchGitHubActivity(
    login: string,
    token: string,
): Promise<GitHubActivity> {
    const response = await fetch('https://api.github.com/graphql', {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
            'User-Agent': 'hypothesis',
        },
        body: JSON.stringify({ query: QUERY, variables: { login } }),
    });
    if (!response.ok) {
        throw new Error(`GitHub API responded ${response.status}`);
    }
    return parseActivityResponse(await response.json(), login);
}
