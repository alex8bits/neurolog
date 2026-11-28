import { openDatabaseAsync } from 'expo-sqlite';
import { LocalDataError } from '@/domain/local-types';
import { getJournalDirectory } from '../../modules/journal-directory';
import type { SqlConnection } from './sql-connection';

export async function openJournalConnection(): Promise<SqlConnection> {
    const directory = await getJournalDirectory();

    if (typeof directory !== 'string' || !directory.startsWith('/')) {
        throw new LocalDataError('unavailable');
    }

    const db = await openDatabaseAsync('journal.sqlite', { useNewConnection: true }, directory);

    return {
        get: (sql, params = []) => db.getFirstAsync(sql, [...params]),
        all: (sql, params = []) => db.getAllAsync(sql, [...params]),
        run: async (sql, params = []) => (await db.runAsync(sql, [...params])).changes,
        exec: (sql) => db.execAsync(sql),
        async transaction<T>(work: () => Promise<T>): Promise<T> {
            let result!: T;
            await db.withTransactionAsync(async () => {
                result = await work();
            });

            return result;
        },
        close: () => db.closeAsync(),
    };
}
