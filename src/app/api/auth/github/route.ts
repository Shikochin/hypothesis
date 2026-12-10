/**
 * `GET /api/auth/github` — start the OAuth flow.
 *
 * 302 to GitHub with an HMAC-signed `state` and a short-lived `hb_oauth_state`
 * cookie. When the GitHub app is not configured the route answers
 * `503 server_error: GitHub OAuth is not configured` so the UI can render a
 * disabled sign-in button instead of a broken redirect.
 */

import { getEnv } from "@/server/database/client";

import { readSessionSecret } from "@/server/auth/csrf";
import {
  buildAuthorizationUrl,
  createOAuthState,
  isGithubConfigured,
  oauthStateCookie,
  readGithubConfig,
} from "@/server/auth/github";
import { handleApi } from "@/server/api/handler";
import { redirectTo, safeReturnTo, withCookies } from "@/server/api/http";
import { apiError } from "@/server/api/response";

export const dynamic = "force-dynamic";

const NOT_CONFIGURED = "GitHub OAuth is not configured";

export async function GET(request: Request): Promise<Response> {
  return handleApi(async () => {
    const env = await getEnv();
    if (!isGithubConfigured(env)) {
      return apiError("server_error", NOT_CONFIGURED, 503);
    }

    const config = readGithubConfig(env, request);
    if (config === null) {
      return apiError("server_error", NOT_CONFIGURED, 503);
    }

    const secret = readSessionSecret(env);
    if (secret === null) {
      return apiError("server_error", "服务器配置不完整：缺少 SESSION_SECRET", 503);
    }

    const url = new URL(request.url);
    const returnTo = safeReturnTo(url.searchParams.get("returnTo"));
    const state = await createOAuthState(secret, returnTo);

    const response = redirectTo(
      buildAuthorizationUrl({
        clientId: config.clientId,
        redirectUri: config.redirectUri,
        state: state.state,
      }),
    );

    return withCookies(response, [oauthStateCookie(request, env, state.cookieValue)]);
  });
}
