import { LocalDataError } from '@/domain/local-types';
import type { SqlConnection } from './sql-connection';

const SCHEMA_VERSION = 1;

const CREATE_SCHEMA_V1 = `
    CREATE TABLE seizures (
        id TEXT PRIMARY KEY NOT NULL,
        occurred_at_ms INTEGER NOT NULL,
        local_date TEXT NOT NULL,
        local_time TEXT NOT NULL,
        utc_offset_seconds INTEGER NOT NULL,
        time_zone TEXT NOT NULL,
        comment TEXT NULL,
        created_at_ms INTEGER NOT NULL
    );

    CREATE INDEX seizures_day_idx ON seizures (local_date DESC, occurred_at_ms DESC, id DESC);

    CREATE TABLE medications (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        name_search TEXT NOT NULL,
        dosage_scaled INTEGER NOT NULL CHECK (
            typeof(dosage_scaled) = 'integer' AND dosage_scaled BETWEEN 1 AND 99999999999
        ),
        unit TEXT NOT NULL CHECK (unit IN ('pil', 'mg', 'ml', 'drop')),
        start_date TEXT NOT NULL,
        end_date TEXT NULL CHECK (end_date IS NULL OR end_date >= start_date),
        intake_days INTEGER NOT NULL,
        break_days INTEGER NOT NULL,
        created_at_ms INTEGER NOT NULL,
        CHECK (
            typeof(intake_days) = 'integer' AND typeof(break_days) = 'integer'
            AND (
                (intake_days = 1 AND break_days = 0)
                OR (intake_days BETWEEN 1 AND 365 AND break_days BETWEEN 1 AND 365)
            )
        )
    );

    CREATE INDEX medications_start_date_idx ON medications (start_date);
    CREATE INDEX medications_end_date_idx ON medications (end_date);
`;

export async function migrateSchema(connection: SqlConnection): Promise<void> {
    await connection.transaction(async () => {
        const version = await connection.get<{ user_version: number }>('PRAGMA user_version');

        if (version?.user_version === SCHEMA_VERSION) {
            return;
        }

        if (version?.user_version !== 0) {
            throw new LocalDataError('incompatible_schema');
        }

        const existingObject = await connection.get('SELECT 1 FROM sqlite_master LIMIT 1');

        if (existingObject !== null) {
            throw new LocalDataError('incompatible_schema');
        }

        await connection.exec(CREATE_SCHEMA_V1);
        await connection.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
    });
}
