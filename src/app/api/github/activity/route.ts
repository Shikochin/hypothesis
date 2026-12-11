/**
 * `GET /api/github/activity` — contribution calendar for the profile in
 * `site.author.socials.github`.
 *
 * Public data, cached for an hour at the edge (`s-maxage`) and again in the
 * browser; the token never leaves the Worker. When `GITHUB_TOKEN` is missing the
 * endpoint answers 503 and the section hides itself.
 */

import { site } from '@/content';
import { getEnv } from '@/server/database/client';
import {
    fetchGitHubActivity,
    loginFromProfileUrl,
} from '@/server/github/activity';
import { handleApi } from '@/server/api/handler';
import { API_ERRORS } from '@/server/api/response';

export const dynamic = 'force-dynamic';

export async function GET(): Promise<Response> {
    return handleApi(async () => {
        const login = loginFromProfileUrl(site.author.socials.github);
        if (login === null) return API_ERRORS.notFound('没有配置 GitHub 主页');

        let token: string | undefined;
        try {
            token = (await getEnv()).GITHUB_TOKEN?.trim();
        } catch {
            return API_ERRORS.unavailable('GitHub 数据暂不可用');
        }
        if (!token) return API_ERRORS.unavailable('GitHub 数据未配置');

        try {
            const activity = await fetchGitHubActivity(login, token);
            return new Response(JSON.stringify({ data: activity }), {
                status: 200,
                headers: {
                    'Content-Type': 'application/json; charset=utf-8',
                    // One hour shared, and serve stale while the next query runs.
                    'Cache-Control':
                        'public, s-maxage=3600, stale-while-revalidate=86400',
                },
            });
        } catch {
            return API_ERRORS.unavailable('GitHub 数据暂时不可用');
        }
    });
}
