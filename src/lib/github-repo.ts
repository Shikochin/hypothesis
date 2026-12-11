/**
 * Public GitHub repository facts, read in the browser.
 *
 * `GET https://api.github.com/repos/{owner}/{repo}` needs no authentication for
 * a public repository and answers with `access-control-allow-origin: *`, so the
 * page can ask GitHub directly and the home page stays static: no token, no
 * Worker proxy, nothing to re-deploy when a star count changes.
 *
 * The trade-off is GitHub's anonymous rate limit (60 requests per hour and IP).
 * A visitor who opens the home page spends one request per project card, so
 * results are cached in `localStorage` for the length of that window and synced
 * again once the hour is up.
 */

export type GitHubRepoRef = { owner: string; repo: string };

export type RepoStats = { stars: number; license: string | null };

/**
 * `https://github.com/<owner>/<repo>` → its two path segments. Anything else (a
 * different host, a profile URL, a deeper path) is not a repository and returns
 * `null`, so the page never asks for something that cannot answer.
 */
export function parseGitHubRepo(url: string): GitHubRepoRef | null {
    let parsed: URL;
    try {
        parsed = new URL(url);
    } catch {
        return null;
    }
    if (parsed.hostname.toLowerCase() !== 'github.com') return null;

    const segments = parsed.pathname
        .replace(/\.git$/, '')
        .split('/')
        .filter(Boolean);
    if (segments.length !== 2) return null;
    return { owner: segments[0]!, repo: segments[1]! };
}

/** Endpoint for one repository's metadata. */
export function repoApiUrl(ref: GitHubRepoRef): string {
    return `https://api.github.com/repos/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.repo)}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Stars and license of one repository.
 *
 * Rejects when GitHub refuses (rate limit, private or missing repository) or
 * answers with an unexpected shape: the caller then shows nothing rather than a
 * number it cannot vouch for.
 */
export async function fetchRepoStats(
    ref: GitHubRepoRef,
    signal?: AbortSignal,
): Promise<RepoStats> {
    const response = await fetch(repoApiUrl(ref), {
        headers: { Accept: 'application/vnd.github+json' },
        signal,
    });
    if (!response.ok)
        throw new Error(`GitHub API responded ${response.status}`);

    const payload: unknown = await response.json();
    if (!isRecord(payload) || typeof payload.stargazers_count !== 'number') {
        throw new Error(
            `GitHub returned no star count for ${ref.owner}/${ref.repo}`,
        );
    }
    const spdx = isRecord(payload.license) ? payload.license.spdx_id : null;
    return {
        stars: payload.stargazers_count,
        // A license GitHub cannot identify is reported as NOASSERTION; show none.
        license:
            typeof spdx === 'string' && spdx !== 'NOASSERTION' ? spdx : null,
    };
}

// ------------------------------------------------------------------- cache

const CACHE_PREFIX = 'gh-repo-stats:v2:';
/** One hour, the length of GitHub's anonymous rate-limit window. */
export const REPO_STATS_TTL_MS = 60 * 60 * 1000;

type CacheEntry = { at: number; stats: RepoStats };

function storage(): Storage | null {
    try {
        return typeof localStorage === 'undefined' ? null : localStorage;
    } catch {
        // Storage can be disabled (private mode, blocked cookies); it is only a cache.
        return null;
    }
}

export function readCachedRepoStats(
    ref: GitHubRepoRef,
    now = Date.now(),
): RepoStats | null {
    const store = storage();
    if (store === null) return null;
    try {
        const raw = store.getItem(`${CACHE_PREFIX}${ref.owner}/${ref.repo}`);
        if (raw === null) return null;
        const entry: unknown = JSON.parse(raw);
        if (
            !isRecord(entry) ||
            typeof entry.at !== 'number' ||
            !isRecord(entry.stats)
        )
            return null;
        if (now - entry.at > REPO_STATS_TTL_MS) return null;
        const { stars, license } = entry.stats;
        if (
            typeof stars !== 'number' ||
            (license !== null && typeof license !== 'string')
        )
            return null;
        return { stars, license };
    } catch {
        return null;
    }
}

export function writeCachedRepoStats(
    ref: GitHubRepoRef,
    stats: RepoStats,
    now = Date.now(),
): void {
    const store = storage();
    if (store === null) return;
    try {
        const entry: CacheEntry = { at: now, stats };
        store.setItem(
            `${CACHE_PREFIX}${ref.owner}/${ref.repo}`,
            JSON.stringify(entry),
        );
    } catch {
        // A full or unavailable store only costs the next page view a request.
    }
}
