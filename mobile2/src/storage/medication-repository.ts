import { assertLocalDate } from '@/domain/local-time';
import { LocalDataError } from '@/domain/local-types';
import type {
    LocalMedication, MedicationFields, MedicationRepository, MedicationStatus,
} from '@/domain/local-types';
import { DOSAGE_FRACTION_DIGITS, validateMedicationFields } from '@/domain/medication-validation';
import { assertDateRange } from '@/utils/period';
import type { DatabaseExecutor } from './database';
import type { SqlExecutor, SqlParameter } from './sql-connection';
import { assertCreationIdentity } from './validation';

const MEDICATION_COLUMNS = `
    id, name, dosage_scaled AS dosageScaled, unit, start_date AS startDate, end_date AS endDate,
    intake_days AS intakeDays, break_days AS breakDays, created_at_ms AS createdAtMs
`;
const STATUSES: readonly MedicationStatus[] = ['planned', 'active', 'finished'];

type MedicationRow = Omit<LocalMedication, 'dosage'> & { dosageScaled: number };
type MedicationRowFields = Omit<MedicationRow, 'id' | 'createdAtMs'>;

function toMedication({ dosageScaled, ...fields }: MedicationRow): LocalMedication {
    const digits = String(dosageScaled).padStart(DOSAGE_FRACTION_DIGITS + 1, '0');

    return {
        ...fields,
        dosage: `${digits.slice(0, -DOSAGE_FRACTION_DIGITS)}.${digits.slice(-DOSAGE_FRACTION_DIGITS)}`,
    };
}

function searchKey(value: string): string {
    return value.trim().normalize('NFC').toLowerCase().normalize('NFC');
}

function normalizeFields(input: MedicationFields): MedicationRowFields {
    const result = validateMedicationFields(input);

    if (!result.valid) {
        const dateIssue = result.field === 'startDate' || result.field === 'endDate';

        throw new LocalDataError('validation', dateIssue ? 'date' : undefined);
    }

    return result.fields;
}

function findMedication(sql: SqlExecutor, id: string): Promise<MedicationRow | null> {
    return sql.get<MedicationRow>(`SELECT ${MEDICATION_COLUMNS} FROM medications WHERE id = ?`, [id]);
}

function medicationValues(row: MedicationRowFields): SqlParameter[] {
    return [
        row.name, searchKey(row.name), row.dosageScaled, row.unit,
        row.startDate, row.endDate, row.intakeDays, row.breakDays,
    ];
}

function matchesCreate(existing: MedicationRow, requested: MedicationRow): boolean {
    return existing.createdAtMs === requested.createdAtMs &&
        existing.name === requested.name &&
        existing.dosageScaled === requested.dosageScaled &&
        existing.unit === requested.unit &&
        existing.startDate === requested.startDate &&
        existing.endDate === requested.endDate &&
        existing.intakeDays === requested.intakeDays &&
        existing.breakDays === requested.breakDays;
}

export function createMedicationRepository(database: DatabaseExecutor): MedicationRepository {
    return {
        async create(input) {
            const { id, createdAtMs } = input;
            assertCreationIdentity(id, createdAtMs);
            const row: MedicationRow = { id, createdAtMs, ...normalizeFields(input) };

            return database.write(async (sql) => {
                const existing = await findMedication(sql, id);

                if (existing) {
                    if (!matchesCreate(existing, row)) {
                        throw new LocalDataError('conflict');
                    }

                    return toMedication(existing);
                }

                await sql.run(`
                    INSERT INTO medications (
                        name, name_search, dosage_scaled, unit, start_date, end_date, intake_days, break_days,
                        id, created_at_ms
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                `, [...medicationValues(row), id, createdAtMs]);

                return toMedication(row);
            });
        },
        getById: (id) => database.read(async (sql) => {
            const row = await findMedication(sql, id);

            return row === null ? null : toMedication(row);
        }),
        update: (id, changes) => database.write(async (sql) => {
            const existing = await findMedication(sql, id);

            if (!existing) {
                throw new LocalDataError('not_found');
            }

            const current = toMedication(existing);
            const {
                name = current.name,
                dosage = current.dosage,
                unit = current.unit,
                startDate = current.startDate,
                endDate = current.endDate,
                intakeDays = current.intakeDays,
                breakDays = current.breakDays,
            } = changes;
            const row: MedicationRow = {
                id,
                createdAtMs: existing.createdAtMs,
                ...normalizeFields({ name, dosage, unit, startDate, endDate, intakeDays, breakDays }),
            };

            await sql.run(`
                UPDATE medications SET name = ?, name_search = ?, dosage_scaled = ?, unit = ?,
                    start_date = ?, end_date = ?, intake_days = ?, break_days = ?
                WHERE id = ?
            `, [...medicationValues(row), id]);

            return toMedication(row);
        }),
        delete: (id) => database.write(async (sql) => (await sql.run('DELETE FROM medications WHERE id = ?', [id])) > 0),
        async suggestNames(query) {
            if (typeof query !== 'string') {
                throw new LocalDataError('validation');
            }

            const search = searchKey(query);

            if (search === '') {
                return [];
            }

            return database.read(async (sql) => {
                const rows = await sql.all<{ name: string }>(`
                    SELECT MIN(name) AS name FROM medications
                    WHERE instr(name_search, ?) > 0
                    GROUP BY name_search
                    ORDER BY instr(name_search, ?) = 1 DESC, name_search ASC
                    LIMIT 5
                `, [search, search]);

                return rows.map(({ name }) => name);
            });
        },
        async list({ today, q, status, from, to }) {
            assertLocalDate(today);
            assertDateRange({ from, to });

            if ((q !== undefined && typeof q !== 'string') || (status !== undefined && !STATUSES.includes(status))) {
                throw new LocalDataError('validation');
            }

            const conditions: string[] = [];
            const params: SqlParameter[] = [today, today];
            const search = q === undefined ? '' : searchKey(q);

            if (search !== '') {
                conditions.push('instr(name_search, ?) > 0');
                params.push(search);
            }

            if (from !== undefined) {
                conditions.push('(end_date IS NULL OR end_date >= ?)');
                params.push(from);
            }

            if (to !== undefined) {
                conditions.push('start_date <= ?');
                params.push(to);
            }

            if (status !== undefined) {
                params.push(status);
            }

            const overlapAndSearch = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
            const statusFilter = status === undefined ? '' : 'WHERE status = ?';

            return database.read(async (sql) => {
                const rows = await sql.all<MedicationRow & { status: MedicationStatus }>(`
                    WITH classified AS (
                        SELECT *, CASE
                            WHEN start_date > ? THEN 'planned'
                            WHEN end_date < ? THEN 'finished'
                            ELSE 'active'
                        END AS status
                        FROM medications ${overlapAndSearch}
                    )
                    SELECT ${MEDICATION_COLUMNS}, status FROM classified ${statusFilter}
                    ORDER BY CASE status WHEN 'planned' THEN 0 WHEN 'active' THEN 1 ELSE 2 END,
                        CASE WHEN status = 'planned' THEN start_date END ASC,
                        CASE WHEN status = 'active' THEN start_date END DESC,
                        CASE WHEN status = 'finished' THEN end_date END DESC,
                        name_search ASC, id ASC
                `, params);

                return rows.map(({ status, ...row }) => ({ ...toMedication(row), status }));
            });
        },
    };
}
