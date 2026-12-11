'use client';

/**
 * Session + CSRF state.
 *
 * `GET /api/auth/session` is fetched once per page and cached in a module-level
 * store, then provided through React context so toolbar, composer, sidebar,
 * thread, report menu and the site dock all agree on who the reader is. The store also feeds
 * `setCsrfToken()` in the API client, which is what every mutation needs.
 */
import {
    createContext,
    useCallback,
    useContext,
    useMemo,
    useSyncExternalStore,
} from 'react';

import {
    buildLoginUrl,
    fetchSession,
    setCsrfToken,
    toErrorMessage,
} from '../api/client';
import type { SessionUser } from '../types';

export type SessionStatus = 'loading' | 'ready' | 'error';

export type SessionSnapshot = {
    status: SessionStatus;
    user: SessionUser | null;
    csrfToken: string | null;
    error: string | null;
};

export type SessionContextValue = SessionSnapshot & {
    /** Re-fetch the session (after login/logout in another tab, or on retry). */
    refresh: () => Promise<void>;
    isAuthenticated: boolean;
    isBanned: boolean;
    isAdmin: boolean;
};

const INITIAL_SNAPSHOT: SessionSnapshot = {
    status: 'loading',
    user: null,
    csrfToken: null,
    error: null,
};

let snapshot: SessionSnapshot = INITIAL_SNAPSHOT;
let inFlight: Promise<void> | null = null;
const listeners = new Set<() => void>();

function emit(): void {
    for (const listener of listeners) listener();
}

function publish(next: SessionSnapshot): void {
    snapshot = next;
    emit();
}

/** Drop the cache, e.g. after a 401 that proves the cookie is gone. */
export function invalidateSession(): void {
    setCsrfToken(null);
    inFlight = null;
    publish(INITIAL_SNAPSHOT);
}

/** Refresh the session. Concurrent callers share the same request. */
export function refreshSession(): Promise<void> {
    if (inFlight) return inFlight;
    inFlight = fetchSession()
        .then((payload) => {
            setCsrfToken(payload.csrfToken || null);
            publish({
                status: 'ready',
                user: payload.user,
                csrfToken: payload.csrfToken || null,
                error: null,
            });
        })
        .catch((error: unknown) => {
            publish({
                status: 'error',
                user: null,
                csrfToken: null,
                error: toErrorMessage(error),
            });
        })
        .finally(() => {
            inFlight = null;
        });
    return inFlight;
}

/** Reuse the resolved session when a deferred feature mounts. */
export function ensureSession(): Promise<void> {
    return snapshot.status === 'ready' ? Promise.resolve() : refreshSession();
}

export function subscribeSession(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

export function getSessionSnapshot(): SessionSnapshot {
    return snapshot;
}

function toContextValue(
    value: SessionSnapshot,
    refresh: () => Promise<void>,
): SessionContextValue {
    const isAuthenticated = value.user !== null;
    return {
        ...value,
        refresh,
        isAuthenticated,
        isBanned: value.user?.status === 'banned',
        isAdmin: value.user?.role === 'admin',
    };
}

/** Store-backed session, usable without a provider (e.g. a single card). */
export function useSessionStore(): SessionContextValue {
    const value = useSyncExternalStore(
        subscribeSession,
        getSessionSnapshot,
        getSessionSnapshot,
    );
    const refresh = useCallback(async () => {
        await refreshSession();
    }, []);
    return useMemo(() => toContextValue(value, refresh), [value, refresh]);
}

export const SessionContext = createContext<SessionContextValue | null>(null);

/** Session from context when mounted inside the layer, otherwise from the store. */
export function useSession(): SessionContextValue {
    const provided = useContext(SessionContext);
    const fallback = useSessionStore();
    return provided ?? fallback;
}

/**
 * True when the signed-in viewer is an admin.
 *
 * Deliberately the role check alone, not `canModerate`: a banned admin is
 * refused by `/admin` itself, so there is no point hiding the entry from them.
 */
export function useIsAdmin(): boolean {
    return useSession().isAdmin;
}

/**
 * Value helper so `AnnotationLayer` can mount the context provider with JSX
 * while this module stays hook-only (no JSX in a `.ts` file).
 */
export function useSessionContextValue(): SessionContextValue {
    return useSessionStore();
}

/** Login URL for the current page, evaluated only in the browser. */
export function loginHrefForCurrentPage(): string {
    return buildLoginUrl();
}
