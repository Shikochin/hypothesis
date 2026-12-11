'use client';

import { useCallback, useEffect, useState, type ComponentType } from 'react';

/** Load an optional UI after its trigger fires and keep it available for reuse. */
export function useDeferredComponent<Props>(
    load: () => Promise<ComponentType<Props>>,
    enabled: boolean,
) {
    const [Component, setComponent] = useState<ComponentType<Props> | null>(
        null,
    );
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        if (!enabled || Component || failed) return;
        let active = true;
        void load().then(
            (Loaded) => {
                if (active) setComponent(() => Loaded);
            },
            () => {
                if (active) setFailed(true);
            },
        );
        return () => {
            active = false;
        };
    }, [load, enabled, Component, failed]);

    const retry = useCallback(() => setFailed(false), []);

    return { Component, failed, retry };
}
