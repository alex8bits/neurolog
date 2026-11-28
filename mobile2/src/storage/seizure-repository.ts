import { assertNotTooFarInFuture, assertStoredMoment } from '@/domain/local-time';
import { LocalDataError } from '@/domain/local-types';
import type { LocalSeizure, SeizureRepository, StoredMoment } from '@/domain/local-types';
import { assertDateRange } from '@/utils/period';
import type { DatabaseExecutor } from './database';
import type { SqlExecutor, SqlParameter } from './sql-connection';
import { assertCreationIdentity, trimText } from './validation';

const SEIZURE_COLUMNS = `
    id, occurred_at_ms AS occurredAtMs, local_date AS localDate, local_time AS localTime,
    utc_offset_seconds AS utcOffsetSeconds, time_zone AS timeZone, comment, created_at_ms AS createdAtMs
`;

function normalizeComment(comment: string | null): string | null {
    return comment === null ? null : trimText(comment, 2_000) || null;
}

function normalizeMoment(input: StoredMoment, nowMs: number): StoredMoment {
    if (typeof input !== 'object' || input === null) {
        throw new LocalDataError('validation', 'stored_moment');
    }

    const { occurredAtMs, localDate, localTime, utcOffsetSeconds, timeZone } = input;
    const moment = { occurredAtMs, localDate, localTime, utcOffsetSeconds, timeZone };
    assertStoredMoment(moment);
    assertNotTooFarInFuture(occurredAtMs, nowMs);

    return moment;
}

function findSeizure(sql: SqlExecutor, id: string): Promise<LocalSeizure | null> {
    return sql.get<LocalSeizure>(`SELECT ${SEIZURE_COLUMNS} FROM seizures WHERE id = ?`, [id]);
}

function matchesCreate(existing: LocalSeizure, requested: LocalSeizure): boolean {
    return existing.createdAtMs === requested.createdAtMs &&
        existing.comment === requested.comment &&
        existing.occurredAtMs === requested.occurredAtMs &&
        existing.localDate === requested.localDate &&
        existing.localTime === requested.localTime &&
        existing.utcOffsetSeconds === requested.utcOffsetSeconds &&
        existing.timeZone === requested.timeZone;
}

export function createSeizureRepository(database: DatabaseExecutor): SeizureRepository {
    return {
        async create(input) {
            const { id, createdAtMs, nowMs } = input;
            assertCreationIdentity(id, createdAtMs);
            const seizure: LocalSeizure = {
                id,
                createdAtMs,
                ...normalizeMoment(input, nowMs),
                comment: normalizeComment(input.comment),
            };

            return database.write(async (sql) => {
                const existing = await findSeizure(sql, id);

                if (existing) {
                    if (!matchesCreate(existing, seizure)) {
                        throw new LocalDataError('conflict');
                    }

                    return existing;
                }

                await sql.run(`
                    INSERT INTO seizures (
                        id, occurred_at_ms, local_date, local_time, utc_offset_seconds, time_zone, comment, created_at_ms
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                `, [
                    id, seizure.occurredAtMs, seizure.localDate, seizure.localTime,
                    seizure.utcOffsetSeconds, seizure.timeZone, seizure.comment, createdAtMs,
                ]);

                return seizure;
            });
        },
        getById: (id) => database.read((sql) => findSeizure(sql, id)),
        async update(id, changes) {
            const moment = changes.moment === undefined ? undefined : normalizeMoment(changes.moment, changes.nowMs);
            const comment = changes.comment === undefined ? undefined : normalizeComment(changes.comment);

            return database.write(async (sql) => {
                const existing = await findSeizure(sql, id);

                if (!existing) {
                    throw new LocalDataError('not_found');
                }

                const seizure = { ...existing, ...moment, comment: comment === undefined ? existing.comment : comment };

                if (moment) {
                    await sql.run(`
                        UPDATE seizures SET occurred_at_ms = ?, local_date = ?, local_time = ?,
                            utc_offset_seconds = ?, time_zone = ?, comment = ?
                        WHERE id = ?
                    `, [
                        moment.occurredAtMs, moment.localDate, moment.localTime,
                        moment.utcOffsetSeconds, moment.timeZone, seizure.comment, id,
                    ]);
                } else if (comment !== undefined) {
                    await sql.run('UPDATE seizures SET comment = ? WHERE id = ?', [comment, id]);
                }

                return seizure;
            });
        },
        delete: (id) => database.write(async (sql) => (await sql.run('DELETE FROM seizures WHERE id = ?', [id])) > 0),
        async list(range = {}) {
            assertDateRange(range);
            const conditions: string[] = [];
            const params: SqlParameter[] = [];

            if (range.from !== undefined) {
                conditions.push('local_date >= ?');
                params.push(range.from);
            }

            if (range.to !== undefined) {
                conditions.push('local_date <= ?');
                params.push(range.to);
            }

            const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

            return database.read((sql) => sql.all<LocalSeizure>(`
                SELECT ${SEIZURE_COLUMNS} FROM seizures ${where}
                ORDER BY local_date DESC, occurred_at_ms DESC, id DESC
            `, params));
        },
    };
}
