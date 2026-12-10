/**
 * `GET /api/auth/github` — start the OAuth flow.
 *
 * 302 to GitHub with an HMAC-signed `state` and a short-lived `hb_oauth_state`
 * cookie. A loopback request in development can instead start a session for
 * the seeded `hypothesis-admin` account. Outside that local flow, an app that
 * is not configured answers `503 server_error: GitHub OAuth is not configured`.
 */

import { getEnv } from "@/server/database/client";

import { readSessionSecret } from "@/server/auth/csrf";
import { isLocalDevelopmentRequest } from "@/server/auth/development";
import { issueSession, sessionCookie, sessionMetadata } from "@/server/auth/session";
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
import { findUserByUsername } from "@/server/database/repositories/users";

const DEVELOPMENT_ADMIN_USERNAME = "hypothesis-admin";

async function localDevelopmentSignIn(request: Request): Promise<Response> {
  const env = await getEnv();
  if (!env.DB) return apiError("server_error", "数据库暂不可用", 500);

  const user = await findUserByUsername(env.DB, DEVELOPMENT_ADMIN_USERNAME);
  if (user === null || user.role !== "admin" || user.status !== "active") {
    return apiError(
      "server_error",
      "本地管理员不可用，请先运行 pnpm db:migrate && pnpm db:seed",
      503,
    );
  }

  const metadata = sessionMetadata(request);
  const issued = await issueSession(env.DB, {
    userId: user.id,
    userAgent: metadata.userAgent,
    ipHash: null,
  });
  const returnTo = safeReturnTo(new URL(request.url).searchParams.get("returnTo"));
  return withCookies(redirectTo(returnTo), [sessionCookie(request, env, issued.token)]);
}

export const dynamic = "force-dynamic";

const NOT_CONFIGURED = "GitHub OAuth is not configured";

export async function GET(request: Request): Promise<Response> {
  return handleApi(async () => {
    if (isLocalDevelopmentRequest(request)) return localDevelopmentSignIn(request);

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
