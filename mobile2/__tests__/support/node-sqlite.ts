import { DatabaseSync } from 'node:sqlite';

import type { SqlConnection, SqlParameter } from '@/storage/sql-connection';

export async function openNodeSqlite(filePath: string): Promise<SqlConnection> {
    const database = new DatabaseSync(filePath);

    return {
        async get<T>(sql: string, params: readonly SqlParameter[] = []) {
            return (database.prepare(sql).get(...params) as T | undefined) ?? null;
        },
        async all<T>(sql: string, params: readonly SqlParameter[] = []) {
            return database.prepare(sql).all(...params) as T[];
        },
        async run(sql, params = []) {
            return Number(database.prepare(sql).run(...params).changes);
        },
        async exec(sql) {
            database.exec(sql);
        },
        async transaction<T>(work: () => Promise<T>) {
            database.exec('BEGIN');

            try {
                const result = await work();
                database.exec('COMMIT');

                return result;
            } catch (error) {
                database.exec('ROLLBACK');

                throw error;
            }
        },
        async close() {
            database.close();
        },
    };
}
