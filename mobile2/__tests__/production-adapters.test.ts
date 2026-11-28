import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readDeviceTimeSnapshot } from '@/platform/device-time';
import { openJournalConnection } from '@/storage/expo-sqlite';
import { localRepositories, newLocalId } from '@/storage/local';

const native = vi.hoisted(() => ({
    getJournalDirectory: vi.fn<() => Promise<string>>(),
    openDatabaseAsync: vi.fn(),
    getCalendars: vi.fn<() => { timeZone: string | null }[]>(),
    randomUUID: vi.fn<() => string>(),
    getFirstAsync: vi.fn(),
    getAllAsync: vi.fn(),
    runAsync: vi.fn(),
    execAsync: vi.fn(),
    closeAsync: vi.fn(),
    withTransactionAsync: vi.fn<(work: () => Promise<void>) => Promise<void>>(),
}));

vi.mock('../modules/journal-directory', () => ({ getJournalDirectory: native.getJournalDirectory }));
vi.mock('expo-sqlite', () => ({ openDatabaseAsync: native.openDatabaseAsync }));
vi.mock('expo-localization', () => ({ getCalendars: native.getCalendars }));
vi.mock('expo-crypto', () => ({ randomUUID: native.randomUUID }));

const directory = '/data/user/0/com.alex8bits.seizure.local/no_backup/journal';

beforeEach(() => {
    vi.resetAllMocks();
    native.getJournalDirectory.mockResolvedValue(directory);
    native.openDatabaseAsync.mockResolvedValue(native);
    native.withTransactionAsync.mockImplementation((work) => work());
    native.getFirstAsync.mockImplementation(async (sql: string) => sql === 'PRAGMA user_version' ? { user_version: 1 } : null);
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe('Android SQLite adapter', () => {
    it('opens lazily and retries without a fallback, sharing the successful connection', async () => {
        expect(native.getJournalDirectory).not.toHaveBeenCalled();
        native.getJournalDirectory.mockRejectedValueOnce(new Error('native details'));
        await expect(localRepositories.seizures.getById('synthetic')).rejects.toMatchObject({ code: 'unavailable', message: 'unavailable' });
        expect(native.openDatabaseAsync).not.toHaveBeenCalled();

        await expect(Promise.all([
            localRepositories.seizures.getById('synthetic seizure'),
            localRepositories.medications.getById('synthetic medication'),
        ])).resolves.toEqual([null, null]);
        expect(native.openDatabaseAsync).toHaveBeenCalledExactlyOnceWith(
            'journal.sqlite', { useNewConnection: true }, directory,
        );
        expect(native.getFirstAsync.mock.calls.slice(1).map(([, params]) => params)).toEqual([
            ['synthetic seizure'], ['synthetic medication'],
        ]);
    });

    it('returns a result only after native commit and binds parameters', async () => {
        const order: string[] = [];
        native.withTransactionAsync.mockImplementation(async (work) => {
            await work();
            order.push('commit');
        });
        native.runAsync.mockResolvedValue({ changes: 3 });

        const sql = await openJournalConnection();
        const changed = await sql.transaction(async () => {
            order.push('write');

            return sql.run('UPDATE synthetic SET value = ?', ['literal']);
        });
        expect(order).toEqual(['write', 'commit']);
        expect(native.runAsync).toHaveBeenCalledExactlyOnceWith('UPDATE synthetic SET value = ?', ['literal']);
        expect(changed).toBe(3);
        await sql.close();
        expect(native.closeAsync).toHaveBeenCalledOnce();
    });

    it('rejects a malformed native path before attempting SQLite open', async () => {
        native.getJournalDirectory.mockResolvedValueOnce('file:///unexpected');
        await expect(openJournalConnection()).rejects.toMatchObject({ code: 'unavailable' });
        expect(native.openDatabaseAsync).not.toHaveBeenCalled();
    });
});

describe('system inputs', () => {
    it('allocates IDs through Expo Crypto', () => {
        const uuid = '00000000-0000-4000-a000-000000000001';
        native.randomUUID.mockReturnValueOnce(uuid);
        expect(newLocalId()).toBe(uuid);
        expect(native.randomUUID).toHaveBeenCalledOnce();
    });

    it('takes a fresh time and timezone snapshot for each action', () => {
        vi.spyOn(Date, 'now').mockReturnValueOnce(10).mockReturnValueOnce(11);
        native.getCalendars.mockReturnValueOnce([{ timeZone: 'Europe/Berlin' }]);
        native.getCalendars.mockReturnValueOnce([{ timeZone: 'Asia/Tokyo' }]);

        expect(readDeviceTimeSnapshot()).toEqual({ nowMs: 10, timeZone: 'Europe/Berlin' });
        expect(readDeviceTimeSnapshot()).toEqual({ nowMs: 11, timeZone: 'Asia/Tokyo' });
    });

    it('reports an unavailable or unsupported device timezone', () => {
        native.getCalendars.mockReturnValueOnce([]).mockReturnValueOnce([{ timeZone: 'Invalid/Zone' }]);
        expect(readDeviceTimeSnapshot).toThrow(expect.objectContaining({ code: 'validation', issue: 'time_zone' }));
        expect(readDeviceTimeSnapshot).toThrow(expect.objectContaining({ code: 'validation', issue: 'time_zone' }));
    });
});
