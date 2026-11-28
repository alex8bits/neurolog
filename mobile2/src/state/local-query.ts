import { readLocalRevision } from './local-revisions';
import type { LocalCollection } from './local-revisions';

export type LocalQueryState<T> =
    | { status: 'loading' }
    | { status: 'ready'; data: T }
    | { status: 'error' };

export function createLocalQuery<T>(
    collection: LocalCollection,
    load: () => Promise<T>,
    publish: (state: LocalQueryState<T>) => void,
) {
    let latest = 0;

    return {
        invalidate() {
            latest += 1;
        },
        async refresh() {
            const request = ++latest;
            const revision = readLocalRevision(collection);
            let result: LocalQueryState<T>;

            try {
                result = { status: 'ready', data: await load() };
            } catch {
                result = { status: 'error' };
            }

            if (request === latest && revision === readLocalRevision(collection)) {
                publish(result);
            }
        },
    };
}
