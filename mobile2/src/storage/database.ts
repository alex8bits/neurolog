import { LocalDataError } from '@/domain/local-types';
import { migrateSchema } from './schema';
import type { SqlConnection, SqlExecutor } from './sql-connection';

export interface DatabaseExecutor {
    read<T>(work: (sql: SqlExecutor) => Promise<T>): Promise<T>;
    write<T>(work: (sql: SqlExecutor) => Promise<T>): Promise<T>;
}

export function createDatabase(
    open: () => Promise<SqlConnection>,
): DatabaseExecutor & { close(): Promise<void> } {
    let connection: SqlConnection | undefined;
    let pending = Promise.resolve();

    function enqueue<T>(work: () => Promise<T>): Promise<T> {
        const result = pending.then(work).catch((error: unknown) => {
            throw error instanceof LocalDataError ? error : new LocalDataError('unavailable');
        });

        pending = result.then(() => undefined, () => undefined);

        return result;
    }

    async function getConnection(): Promise<SqlConnection> {
        if (connection) {
            return connection;
        }

        const opened = await open();

        try {
            await migrateSchema(opened);
        } catch (error) {
            try {
                await opened.close();
            } catch {
                // Preserve the migration error if cleanup also fails.
            }

            throw error;
        }

        connection = opened;

        return opened;
    }

    return {
        read: (work) => enqueue(async () => work(await getConnection())),
        write: (work) => enqueue(async () => {
            const sql = await getConnection();

            return sql.transaction(() => work(sql));
        }),
        close: () => enqueue(async () => {
            await connection?.close();
            connection = undefined;
        }),
    };
}
