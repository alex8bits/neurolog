type LocalCollection = 'seizures' | 'medications';

const revisions = { seizures: 0, medications: 0 };
const listeners = {
    seizures: new Set<() => void>(),
    medications: new Set<() => void>(),
};

export function readLocalRevision(collection: LocalCollection): number {
    return revisions[collection];
}

export function notifyLocalChange(collection: LocalCollection): void {
    revisions[collection] += 1;
    listeners[collection].forEach((listener) => listener());
}

export function subscribeLocalRevision(collection: LocalCollection, listener: () => void): () => void {
    listeners[collection].add(listener);

    return () => {
        listeners[collection].delete(listener);
    };
}

export type { LocalCollection };
