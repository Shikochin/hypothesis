/**
 * Route handler wrapper.
 *
 * Any error that escapes a route handler (a database failure, a bug in a
 * mapper) becomes a generic `500 server_error` with no internal details in the
 * response, and is logged server-side without request bodies or secrets.
 */

import { API_ERRORS } from '@/server/api/response';

export async function handleApi(
    run: () => Promise<Response>,
): Promise<Response> {
    try {
        return await run();
    } catch (error) {
        const message =
            error instanceof Error ? error.message : 'unknown error';
        // Log the message only: never the request body, headers, tokens or secrets.
        console.error(`[api] unhandled error: ${message}`);
        return API_ERRORS.server();
    }
}
