import { LocalDataError } from '@/domain/local-types';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function assertCreationIdentity(id: string, createdAtMs: number): void {
    if (typeof id !== 'string' || id.length !== 36 || !UUID.test(id) || !Number.isSafeInteger(createdAtMs)) {
        throw new LocalDataError('validation');
    }
}

export function trimText(value: unknown, maxLength: number): string {
    if (typeof value !== 'string') {
        throw new LocalDataError('validation');
    }

    const trimmed = value.trim();

    if (Array.from(trimmed).length > maxLength) {
        throw new LocalDataError('validation');
    }

    return trimmed;
}
