import { mkdtemp, rm, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { captureMoment } from '@/domain/local-time';
import type { CreateMedicationInput, CreateSeizureInput, StoredMoment } from '@/domain/local-types';
import { validateMedicationFields } from '@/domain/medication-validation';
import { createDatabase } from '@/storage/database';
import { createLocalRepositories } from '@/storage/repositories';
import { openNodeSqlite } from './support/node-sqlite';

const TODAY = '2026-11-28';
const NOW_MS = Date.UTC(2026, 10, 28, 12);

function localId(index: number): string {
    return `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`;
}

function seizureInput(index: number, moment: StoredMoment, comment: string | null = null): CreateSeizureInput {
    return { ...moment, id: localId(index), comment, createdAtMs: NOW_MS, nowMs: NOW_MS };
}

function medicationInput(index: number, changes: Partial<CreateMedicationInput> = {}): CreateMedicationInput {
    return {
        id: localId(index),
        name: 'Азбука',
        dosage: '2.5',
        unit: 'mg',
        startDate: '2026-11-08',
        endDate: null,
        intakeDays: 1,
        breakDays: 0,
        createdAtMs: NOW_MS,
        ...changes,
    };
}

describe('Local repositories on a SQLite file', () => {
    let directory: string;
    let filePath: string;
    let database: ReturnType<typeof createDatabase>;
    let repositories: ReturnType<typeof createLocalRepositories>;

    function openRepositories() {
        database = createDatabase(() => openNodeSqlite(filePath));
        repositories = createLocalRepositories(database);
    }

    beforeEach(async () => {
        directory = await mkdtemp(join(tmpdir(), 'mobile2-repositories-'));
        filePath = join(directory, 'journal.sqlite');
        openRepositories();
    });

    afterEach(async () => {
        try {
            await database.close();
        } finally {
            await rm(filePath, { force: true });
            await rmdir(directory);
        }
    });

    it('reuses the same seizure ID in parallel and preserves the moment during a comment-only edit', async () => {
        const moment = captureMoment(Date.UTC(2026, 10, 27, 21, 4, 5, 678), 'Asia/Novosibirsk');
        const input = seizureInput(1, moment, '  Запись с апострофом: \'  ');
        const id = input.id;
        const [created, retried] = await Promise.all([
            repositories.seizures.create(input),
            repositories.seizures.create({ ...input, comment: "Запись с апострофом: '" }),
        ]);
        expect(created).toEqual({ ...moment, id, createdAtMs: NOW_MS, comment: "Запись с апострофом: '" });
        expect(retried).toEqual(created);
        expect(await repositories.seizures.list()).toEqual([created]);
        await expect(repositories.seizures.create({ ...input, comment: 'Другой комментарий' }))
            .rejects.toMatchObject({ code: 'conflict', message: 'conflict' });

        expect(await repositories.seizures.update(id, { comment: '  ' })).toEqual({ ...created, comment: null });
        const replacement = captureMoment(NOW_MS + 300_000, 'UTC');
        await expect(repositories.seizures.update(id, { moment: replacement, nowMs: NOW_MS - 1 }))
            .rejects.toMatchObject({ code: 'validation', issue: 'future_moment' });
        expect(await repositories.seizures.getById(id)).toEqual({ ...created, comment: null });
        const updated = await repositories.seizures.update(id, { moment: replacement, nowMs: NOW_MS, comment: null });
        expect(updated).toEqual({ ...replacement, id, createdAtMs: NOW_MS, comment: null });

        await database.close();
        openRepositories();
        expect(await repositories.seizures.getById(id)).toEqual(updated);
        expect(await repositories.seizures.delete(id)).toBe(true);
        expect(await repositories.seizures.delete(id)).toBe(false);
        expect(await repositories.seizures.getById(id)).toBeNull();
        await expect(repositories.seizures.update(id, { comment: null })).rejects.toMatchObject({ code: 'not_found' });
    });

    it('lists seizures by the stored day, then by moment and ID in descending order', async () => {
        const tiedMoment = captureMoment(Date.UTC(2026, 10, 28, 1), 'UTC');
        const inputs = [
            seizureInput(1, captureMoment(Date.UTC(2026, 8, 1), 'UTC')),
            seizureInput(2, captureMoment(Date.UTC(2026, 10, 27, 23), 'Asia/Novosibirsk')),
            seizureInput(3, tiedMoment),
            seizureInput(4, tiedMoment),
            seizureInput(5, captureMoment(Date.UTC(2026, 10, 28, 2), 'America/Los_Angeles')),
        ];
        await Promise.all(inputs.map((input) => repositories.seizures.create(input)));

        async function listIds(range?: { from?: string; to?: string }) {
            return (await repositories.seizures.list(range)).map(({ id }) => id);
        }

        expect(await listIds()).toEqual([4, 3, 2, 5, 1].map(localId));
        expect(await listIds({ from: TODAY, to: TODAY })).toEqual([4, 3, 2].map(localId));
        expect(await listIds({ from: '2026-11-27' })).toEqual([4, 3, 2, 5].map(localId));
        expect(await listIds({ to: '2026-11-27' })).toEqual([5, 1].map(localId));
        expect(await listIds({ from: '2026-11-29' })).toEqual([]);
        await expect(listIds({ from: TODAY, to: '2026-11-27' })).rejects.toMatchObject({
            code: 'validation', issue: 'date',
        });
        await expect(repositories.seizures.create({ ...inputs[0], id: 'invalid' })).rejects.toMatchObject({
            code: 'validation',
        });
    });

    it('stores exact medication doses and handles partial edits, replay and deletion', async () => {
        const input = medicationInput(1, { name: '  Препарат  ', dosage: '0999999,99999', endDate: TODAY });
        const id = input.id;
        const [created, retried] = await Promise.all([
            repositories.medications.create(input),
            repositories.medications.create({ ...input, name: 'Препарат', dosage: '999999.99999' }),
        ]);
        expect(created).toEqual({ ...input, name: 'Препарат', dosage: '999999.99999' });
        expect(retried).toEqual(created);
        expect(await repositories.medications.list({ today: TODAY })).toEqual([{ ...created, status: 'active' }]);
        await expect(repositories.medications.create({ ...input, dosage: '999999.99998' }))
            .rejects.toMatchObject({ code: 'conflict', message: 'conflict' });

        const updated = await repositories.medications.update(id, { dosage: '0,00001', endDate: null });
        expect(updated).toEqual({ ...created, dosage: '0.00001', endDate: null });

        await database.close();
        openRepositories();
        expect(await repositories.medications.getById(id)).toEqual(updated);
        expect(await repositories.medications.delete(id)).toBe(true);
        expect(await repositories.medications.delete(id)).toBe(false);
        expect(await repositories.medications.getById(id)).toBeNull();
        await expect(repositories.medications.update(id, {})).rejects.toMatchObject({ code: 'not_found' });
    });

    it('uses inclusive medication dates, status sort keys and literal Unicode search', async () => {
        const inputs = [
            medicationInput(1, { name: 'Азбука', startDate: '2026-11-29' }),
            medicationInput(2, { name: 'АЗБУКА', startDate: '2026-11-29' }),
            medicationInput(3, { name: 'Ясень', startDate: '2026-11-29' }),
            medicationInput(4, { startDate: '2026-12-01' }),
            medicationInput(5, { startDate: TODAY, endDate: TODAY, intakeDays: 365, breakDays: 365 }),
            medicationInput(6, { name: 'ЁЛКА %_', startDate: '2026-11-02', breakDays: 365 }),
            medicationInput(7, { endDate: '2026-11-27' }),
            medicationInput(8, { endDate: '2026-11-20' }),
        ];
        await Promise.all(inputs.toReversed().map((input) => repositories.medications.create(input)));

        const list = await repositories.medications.list({ today: TODAY });
        expect(list.map(({ id, status }) => [id, status])).toEqual([
            [localId(1), 'planned'], [localId(2), 'planned'], [localId(3), 'planned'], [localId(4), 'planned'],
            [localId(5), 'active'], [localId(6), 'active'], [localId(7), 'finished'], [localId(8), 'finished'],
        ]);
        expect(list[0].dosage).toBe('2.50000');
        expect(await repositories.medications.list({ today: TODAY, from: TODAY, to: TODAY, status: 'active' }))
            .toEqual(list.slice(4, 6));
        expect(await repositories.medications.list({ today: TODAY, from: '2026-11-29' })).toEqual(list.slice(0, 4).concat(list[5]));
        expect(await repositories.medications.list({ today: TODAY, to: TODAY })).toEqual(list.slice(4));
        expect(await repositories.medications.list({ today: TODAY, q: '  е\u0308лка %_  ' })).toEqual([list[5]]);
        expect(await repositories.medications.list({ today: TODAY, q: '%_' })).toEqual([list[5]]);
        expect(await repositories.medications.list({ today: TODAY, from: '2026-11-29', to: '2026-11-29', status: 'finished' }))
            .toEqual([]);

        const accented = await repositories.medications.create(medicationInput(9, { name: 'J\u030C' }));
        expect(await repositories.medications.list({ today: TODAY, q: '\u01F0' }))
            .toEqual([expect.objectContaining({ id: accented.id })]);
    });

    it('suggests up to five distinct stored names in prefix-first order and follows deletion', async () => {
        const { medications } = repositories;
        expect(await medications.suggestNames('ёлка')).toEqual([]);

        const decomposedName = 'Е\u0308лка %_';
        const finishedName = 'ЁЛКА %_';
        const inputs = [
            medicationInput(1, { name: decomposedName, startDate: '2026-12-01' }),
            medicationInput(2, { name: finishedName, endDate: '2026-11-27' }),
            medicationInput(3, { name: 'Ёлка 1' }),
            medicationInput(4, { name: 'Ёлка 2' }),
            medicationInput(5, { name: 'Ёлка 3' }),
            medicationInput(6, { name: 'Альфа ёлка' }),
            medicationInput(7, { name: 'Бета ёлка' }),
            medicationInput(8, { name: 'Смесь A_' }),
            medicationInput(9, { name: 'Смесь %A' }),
        ];
        await Promise.all(inputs.map((input) => medications.create(input)));

        expect(await medications.suggestNames('  ')).toEqual([]);
        expect(await medications.suggestNames('  е\u0308лКа  ')).toEqual([
            finishedName, 'Ёлка 1', 'Ёлка 2', 'Ёлка 3', 'Альфа ёлка',
        ]);
        expect(await medications.suggestNames('%_')).toEqual([finishedName]);

        await medications.delete(localId(2));
        expect(await medications.suggestNames('%_')).toEqual([decomposedName]);
        await medications.delete(localId(1));
        expect(await medications.suggestNames('%_')).toEqual([]);
    });

    it('rejects invalid dosage, dates and cycle without changing the medication', async () => {
        const saved = await repositories.medications.create(medicationInput(1));

        for (const dosage of ['0', '1.000001', '1e-5', '1000000']) {
            await expect(repositories.medications.update(saved.id, { dosage })).rejects.toMatchObject({ code: 'validation' });
        }

        await expect(repositories.medications.update(saved.id, { intakeDays: 2 })).rejects.toMatchObject({ code: 'validation' });
        await expect(repositories.medications.update(saved.id, { breakDays: 366 })).rejects.toMatchObject({ code: 'validation' });
        await expect(repositories.medications.update(saved.id, { endDate: '2026-11-07' })).rejects.toMatchObject({
            code: 'validation', issue: 'date',
        });
        await expect(repositories.medications.list({ today: '2026-02-29' })).rejects.toMatchObject({
            code: 'validation', issue: 'date',
        });
        expect(await repositories.medications.getById(saved.id)).toEqual(saved);
    });

    it('identifies the invalid form field and normalizes trimmed decimal input exactly', () => {
        const input = medicationInput(1, { name: '  Препарат  ', dosage: ' 0,00001 ' });
        expect(validateMedicationFields(input)).toMatchObject({
            valid: true, fields: { name: 'Препарат', dosageScaled: 1 },
        });
        expect(validateMedicationFields({ ...input, name: '  ' })).toEqual({ valid: false, field: 'name' });
        expect(validateMedicationFields({ ...input, dosage: '1.000001' })).toEqual({ valid: false, field: 'dosage' });
        expect(validateMedicationFields({ ...input, startDate: '2026-02-29' })).toEqual({ valid: false, field: 'startDate' });
        expect(validateMedicationFields({ ...input, endDate: '2026-11-07' })).toEqual({ valid: false, field: 'endDate' });
        expect(validateMedicationFields({ ...input, intakeDays: 0 })).toEqual({ valid: false, field: 'intakeDays' });
        expect(validateMedicationFields({ ...input, intakeDays: 2 })).toEqual({ valid: false, field: 'breakDays' });
    });
});
