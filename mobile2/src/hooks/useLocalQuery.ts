import { useFocusEffect } from 'expo-router';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { createLocalQuery } from '@/state/local-query';
import type { LocalQueryState } from '@/state/local-query';
import { subscribeLocalRevision } from '@/state/local-revisions';
import type { LocalCollection } from '@/state/local-revisions';

export function useLocalQuery<T>(
    collection: LocalCollection,
    key: string,
    enabled: boolean,
    load: () => Promise<T>,
): LocalQueryState<T> & { retry: () => void } {
    const [result, setResult] = useState<{ key: string; collection: LocalCollection; state: LocalQueryState<T> }>();
    const committed = useRef({ key, collection, enabled, load });
    const refreshRef = useRef<() => void>(undefined);

    useLayoutEffect(() => {
        committed.current = { key, collection, enabled, load };
    });

    useFocusEffect(useCallback(() => {
        if (!enabled) {
            return;
        }

        const pending = { key, collection, state: { status: 'loading' } as const };
        const isCurrent = () => committed.current.enabled
            && committed.current.key === key && committed.current.collection === collection;
        const query = createLocalQuery(collection, () => committed.current.load(), (state) => {
            if (isCurrent()) {
                setResult({ key, collection, state });
            }
        });
        const refresh = () => {
            if (isCurrent() && (AppState.currentState === 'active' || AppState.currentState === null)) {
                setResult(pending);
                void query.refresh();
            }
        };

        refreshRef.current = refresh;
        const unsubscribe = subscribeLocalRevision(collection, refresh);
        const appState = AppState.addEventListener('change', (state) => {
            if (state === 'active') {
                refresh();
            } else {
                query.invalidate();
            }
        });

        refresh();

        return () => {
            refreshRef.current = undefined;
            query.invalidate();
            unsubscribe();
            appState.remove();
        };
    }, [collection, enabled, key]));

    const retry = useCallback(() => refreshRef.current?.(), []);
    const state = enabled && result?.collection === collection && result.key === key
        ? result.state
        : { status: 'loading' as const };

    return { ...state, retry };
}
