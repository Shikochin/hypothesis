// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
    fetchRepoStats,
    parseGitHubRepo,
    readCachedRepoStats,
    REPO_STATS_TTL_MS,
    repoApiUrl,
    writeCachedRepoStats,
} from '@/lib/github-repo';

/**
 * Public GitHub repository facts, as read by the project cards in the browser.
 */

function jsonResponse(payload: unknown, status = 200): Response {
    return {
        ok: status >= 200 && status < 400,
        status,
        json: async () => payload,
    } as unknown as Response;
}

afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
});

describe('parseGitHubRepo', () => {
    it('accepts a repository URL on github.com', () => {
        expect(parseGitHubRepo('https://github.com/rhythmeta/maimaid')).toEqual(
            {
                owner: 'rhythmeta',
                repo: 'maimaid',
            },
        );
        expect(
            parseGitHubRepo('https://github.com/Shikochin/hypothesis/'),
        ).toEqual({
            owner: 'Shikochin',
            repo: 'hypothesis',
        });
        expect(parseGitHubRepo('https://GitHub.com/a/b.git')).toEqual({
            owner: 'a',
            repo: 'b',
        });
    });

    it('rejects anything that is not one repository', () => {
        for (const url of [
            'https://gitlab.com/a/b',
            'https://github.com/Shikochin',
            'https://github.com/a/b/tree/main',
            'https://example.com/github.com/a/b',
            'not a url',
        ]) {
            expect(parseGitHubRepo(url)).toBeNull();
        }
    });

    it('builds the API URL with both segments encoded', () => {
        expect(repoApiUrl({ owner: 'a b', repo: 'c/d' })).toBe(
            'https://api.github.com/repos/a%20b/c%2Fd',
        );
    });
});

describe('fetchRepoStats', () => {
    it('returns the star count and the SPDX license id, without credentials', async () => {
        const fetch = vi.fn(async (_url: string, _init?: RequestInit) =>
            jsonResponse({ stargazers_count: 13, license: { spdx_id: 'MIT' } }),
        );
        vi.stubGlobal('fetch', fetch);

        await expect(
            fetchRepoStats({ owner: 'rhythmeta', repo: 'maimaid' }),
        ).resolves.toEqual({
            stars: 13,
            license: 'MIT',
        });
        const [url, init] = fetch.mock.calls[0]!;
        expect(url).toBe('https://api.github.com/repos/rhythmeta/maimaid');
        expect(init).toMatchObject({
            headers: { Accept: 'application/vnd.github+json' },
        });
        expect(JSON.stringify(init)).not.toMatch(/authorization|token/i);
    });

    it('reports no license when the repository has none or GitHub cannot identify it', async () => {
        const fetch = vi.fn(async () =>
            jsonResponse({ stargazers_count: 0, license: null }),
        );
        vi.stubGlobal('fetch', fetch);
        await expect(
            fetchRepoStats({ owner: 'a', repo: 'b' }),
        ).resolves.toEqual({
            stars: 0,
            license: null,
        });

        fetch.mockImplementationOnce(async () =>
            jsonResponse({
                stargazers_count: 2,
                license: { spdx_id: 'NOASSERTION' },
            }),
        );
        await expect(
            fetchRepoStats({ owner: 'a', repo: 'b' }),
        ).resolves.toEqual({
            stars: 2,
            license: null,
        });
    });

    it('rejects instead of guessing when GitHub refuses or answers with an unexpected shape', async () => {
        const fetch = vi.fn(async () =>
            jsonResponse({ message: 'Not Found' }, 404),
        );
        vi.stubGlobal('fetch', fetch);
        await expect(fetchRepoStats({ owner: 'a', repo: 'b' })).rejects.toThrow(
            /404/,
        );

        fetch.mockImplementationOnce(async () => jsonResponse({}));
        await expect(fetchRepoStats({ owner: 'a', repo: 'b' })).rejects.toThrow(
            /star count/,
        );
    });
});

describe('repo stats cache', () => {
    const ref = { owner: 'rhythmeta', repo: 'maimaid' };

    beforeEach(() => {
        localStorage.clear();
    });

    it('returns what was stored and forgets it once the window has passed', () => {
        writeCachedRepoStats(ref, { stars: 13, license: 'MIT' }, 1_000);
        expect(readCachedRepoStats(ref, 1_000)).toEqual({
            stars: 13,
            license: 'MIT',
        });
        expect(readCachedRepoStats(ref, 1_000 + REPO_STATS_TTL_MS)).toEqual({
            stars: 13,
            license: 'MIT',
        });
        expect(
            readCachedRepoStats(ref, 1_000 + REPO_STATS_TTL_MS + 1),
        ).toBeNull();
    });

    it('misses for another repository and for a damaged entry', () => {
        writeCachedRepoStats(ref, { stars: 13, license: 'MIT' });
        expect(
            readCachedRepoStats({ owner: 'rhythmeta', repo: 'chunithmd' }),
        ).toBeNull();

        localStorage.setItem('gh-repo-stats:v2:rhythmeta/maimaid', '{not json');
        expect(readCachedRepoStats(ref)).toBeNull();

        localStorage.setItem(
            'gh-repo-stats:v2:rhythmeta/maimaid',
            JSON.stringify({ at: 1, stats: { stars: '13' } }),
        );
        expect(readCachedRepoStats(ref, 1)).toBeNull();
    });
});
