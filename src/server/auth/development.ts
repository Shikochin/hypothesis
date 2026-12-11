/**
 * Local-only sign-in for inspecting the dashboard without a GitHub OAuth app.
 *
 * This is deliberately gated by both the build environment and the request
 * origin. Deployed Workers must always use the regular GitHub OAuth flow.
 */
export function isLocalDevelopmentRequest(
    request: Request,
    nodeEnv: string | undefined = process.env.NODE_ENV,
): boolean {
    if (nodeEnv !== 'development') return false;

    try {
        const url = new URL(request.url);
        return (
            (url.protocol === 'http:' || url.protocol === 'https:') &&
            ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
        );
    } catch {
        return false;
    }
}
