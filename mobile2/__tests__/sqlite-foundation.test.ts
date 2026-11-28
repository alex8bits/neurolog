import { mkdtemp, rm, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDatabase } from '@/storage/database';
import type { SqlConnection, SqlExecutor } from '@/storage/sql-connection';
import { openNodeSqlite } from './support/node-sqlite';

const v1Schema = {
    version: 1,
    objects: [
        'medications',
        'medications_end_date_idx',
        'medications_start_date_idx',
        'seizures',
        'seizures_day_idx',
    ],
};

async function readSchema(sql: SqlExecutor) {
    const version = await sql.get<{ user_version: number }>('PRAGMA user_version');
    const objects = await sql.all<{ name: string }>(
        'SELECT name FROM sqlite_master WHERE sql IS NOT NULL ORDER BY name',
    );

    return { version: version?.user_version, objects: objects.map(({ name }) => name) };
}

function insertSeizure(sql: SqlExecutor, id: string, comment: string | null) {
    return sql.run(`
        INSERT INTO seizures (
            id, occurred_at_ms, local_date, local_time, utc_offset_seconds, time_zone, comment, created_at_ms
        ) VALUES (?, 0, '1970-01-01', '00:00:00.000', 0, 'UTC', ?, 0)
    `, [id, comment]);
}

describe('SQLite foundation', () => {
    let directory: string;
    let filePath: string;
    let closeDatabases: (() => Promise<void>)[];

    beforeEach(async () => {
        directory = await mkdtemp(join(tmpdir(), 'mobile2-sqlite-'));
        filePath = join(directory, 'journal.sqlite');
        closeDatabases = [];
    });

    afterEach(async () => {
        try {
            await Promise.all(closeDatabases.map((close) => close()));
        } finally {
            await rm(filePath, { force: true });
            await rmdir(directory);
        }
    });

    function makeDatabase(open = () => openNodeSqlite(filePath)) {
        const database = createDatabase(open);
        closeDatabases.push(database.close);

        return database;
    }

    async function withFileConnection<T>(work: (connection: SqlConnection) => Promise<T>): Promise<T> {
        const connection = await openNodeSqlite(filePath);

        try {
            return await work(connection);
        } finally {
            await connection.close();
        }
    }

    it('migrates an empty file to v1 and reopens it with saved data', async () => {
        expect(await withFileConnection(readSchema)).toEqual({ version: 0, objects: [] });

        const database = makeDatabase();
        expect(await database.read(readSchema)).toEqual(v1Schema);
        const index = await database.read((sql) => sql.all<{ name: string; desc: number; key: number }>(
            'PRAGMA index_xinfo(seizures_day_idx)',
        ));
        expect(index.filter(({ key }) => key === 1).map(({ name, desc }) => [name, desc])).toEqual([
            ['local_date', 1],
            ['occurred_at_ms', 1],
            ['id', 1],
        ]);
        expect(await database.write((sql) => insertSeizure(sql, 'saved', 'persisted'))).toBe(1);
        await database.close();

        const reopened = makeDatabase();
        expect(await reopened.read(readSchema)).toEqual(v1Schema);
        expect(await reopened.read((sql) => sql.get(
            'SELECT comment FROM seizures WHERE id = ?', ['saved'],
        ))).toEqual({ comment: 'persisted' });
    });

    it.each([0, 2])('preserves an incompatible v%i file', async (version) => {
        await withFileConnection(async (sql) => {
            await sql.exec('CREATE TABLE existing (value TEXT NOT NULL)');
            await sql.run('INSERT INTO existing (value) VALUES (?)', ['keep this']);
            await sql.exec(`PRAGMA user_version = ${version}`);
        });

        const database = makeDatabase();
        const read = vi.fn(readSchema);
        await expect(database.read(read)).rejects.toMatchObject({ code: 'incompatible_schema' });
        expect(read).not.toHaveBeenCalled();

        await withFileConnection(async (sql) => {
            expect(await readSchema(sql)).toEqual({ version, objects: ['existing'] });
            expect(await sql.get('SELECT value FROM existing')).toEqual({ value: 'keep this' });
        });
    });

    it('rolls back DDL and the version together, closes the failed connection and retries', async () => {
        const connection = await openNodeSqlite(filePath);
        const close = vi.fn(connection.close);
        let migratedBeforeFailure: Awaited<ReturnType<typeof readSchema>> | undefined;
        const open = vi.fn(() => openNodeSqlite(filePath)).mockResolvedValueOnce({
            ...connection,
            close,
            transaction: (work) => connection.transaction(async () => {
                await work();
                migratedBeforeFailure = await readSchema(connection);

                throw new Error('simulated migration failure');
            }),
        });
        const database = makeDatabase(open);

        await expect(database.read(readSchema)).rejects.toMatchObject({
            code: 'unavailable',
            message: 'unavailable',
        });
        expect(migratedBeforeFailure).toEqual(v1Schema);
        expect(close).toHaveBeenCalledOnce();
        expect(await withFileConnection(readSchema)).toEqual({ version: 0, objects: [] });

        expect(await database.read(readSchema)).toEqual(v1Schema);
        expect(open).toHaveBeenCalledTimes(2);
    });

    it('retries after an open failure without exposing the native message', async () => {
        const open = vi.fn(() => openNodeSqlite(filePath)).mockRejectedValueOnce(new Error(filePath));
        const database = makeDatabase(open);

        await expect(database.read(readSchema)).rejects.toMatchObject({
            code: 'unavailable',
            message: 'unavailable',
        });
        expect(await database.read(readSchema)).toEqual(v1Schema);
        expect(open).toHaveBeenCalledTimes(2);
    });

    it('rolls back a failed mutation and continues running operations', async () => {
        const database = makeDatabase();
        await database.write((sql) => insertSeizure(sql, 'kept', 'original'));

        await expect(database.write(async (sql) => {
            await insertSeizure(sql, 'discarded', null);
            await sql.run('UPDATE seizures SET comment = ? WHERE id = ?', ['changed', 'kept']);
            await sql.exec('SELECT * FROM private_native_detail');
        })).rejects.toMatchObject({ code: 'unavailable', message: 'unavailable' });

        expect(await database.read((sql) => sql.all('SELECT id, comment FROM seizures'))).toEqual([
            { id: 'kept', comment: 'original' },
        ]);
        expect(await database.write((sql) => insertSeizure(sql, 'next', null))).toBe(1);
    });

    it('shares the first open and waits to read until the active write commits', async () => {
        const open = vi.fn(() => openNodeSqlite(filePath));
        const database = makeDatabase(open);
        const started = Promise.withResolvers<void>();
        const resume = Promise.withResolvers<void>();
        const read = vi.fn((sql: SqlExecutor) => sql.get('SELECT id FROM seizures'));

        const write = database.write(async (sql) => {
            await insertSeizure(sql, 'committed', null);
            started.resolve();
            await resume.promise;

            return 'saved';
        });
        const firstRead = database.read(read);
        await started.promise;
        const duringWrite = database.read(read);
        await new Promise<void>((resolve) => setImmediate(resolve));

        const callsBeforeCommit = read.mock.calls.length;
        resume.resolve();

        expect(await Promise.all([write, firstRead, duringWrite])).toEqual([
            'saved',
            { id: 'committed' },
            { id: 'committed' },
        ]);
        expect(callsBeforeCommit).toBe(0);
        expect(open).toHaveBeenCalledOnce();
    });
});
