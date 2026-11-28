import { describe, expect, it, vi } from 'vitest';

import { captureMoment, localDateAt } from '@/domain/local-time';
import type { DateRange, SeizureRepository } from '@/domain/local-types';
import { readReport } from '@/features/report/report-snapshot';
import { createDatabase } from '@/storage/database';
import { createSeizureRepository } from '@/storage/seizure-repository';
import type { PeriodFilter } from '@/utils/period';
import { openNodeSqlite } from './support/node-sqlite';

const today = '2026-11-28';

describe('report snapshot', () => {
    it.each<{ filter: PeriodFilter; range: DateRange; periodLabel: string }>([
        { filter: { kind: 'all' }, range: {}, periodLabel: 'Весь журнал' },
        { filter: { kind: 'today' }, range: { from: today, to: today }, periodLabel: '28.11.2026' },
        {
            filter: { kind: 'last7' },
            range: { from: '2026-11-22', to: today },
            periodLabel: '22.11.2026 — 28.11.2026',
        },
        {
            filter: { kind: 'last30' },
            range: { from: '2026-10-30', to: today },
            periodLabel: '30.10.2026 — 28.11.2026',
        },
        {
            filter: { kind: 'custom', from: '2026-11-27', to: '2026-11-27' },
            range: { from: '2026-11-27', to: '2026-11-27' },
            periodLabel: '27.11.2026',
        },
        {
            filter: { kind: 'custom', from: today, to: '2026-12-01' },
            range: { from: today, to: '2026-12-01' },
            periodLabel: '28.11.2026 — 01.12.2026',
        },
    ])('passes the range for $periodLabel to one read', async ({ filter, range, periodLabel }) => {
        const list = vi.fn<SeizureRepository['list']>().mockResolvedValue([]);

        await expect(readReport({ list }, filter, today)).resolves.toEqual({
            range, periodLabel, totalEntries: 0, daysWithSeizures: 0, days: [],
        });
        expect(list.mock.calls).toEqual([[range]]);
    });

    it('rejects reversed dates before reading', async () => {
        const list = vi.fn<SeizureRepository['list']>();

        await expect(readReport({ list }, { kind: 'custom', from: '2026-11-29', to: today }, today))
            .rejects.toMatchObject({ code: 'validation', issue: 'date' });
        expect(list).not.toHaveBeenCalled();
    });

    it('propagates a repository read error', async () => {
        const error = new Error('Read failed');
        const list = vi.fn<SeizureRepository['list']>().mockRejectedValue(error);

        await expect(readReport({ list }, { kind: 'all' }, today)).rejects.toBe(error);
        expect(list.mock.calls).toEqual([[{}]]);
    });

    it('includes both SQLite bounds and keeps stored dates, times, order, and comments across time zones', async () => {
        const database = createDatabase(() => openNodeSqlite(':memory:'));
        const seizures = createSeizureRepository(database);
        const nowMs = Date.UTC(2026, 10, 30, 12);
        const sameTime = Date.UTC(2026, 10, 29, 14, 59, 59, 999);
        const rows: [number, string, string | null][] = [
            [Date.UTC(2026, 10, 26, 23, 59, 59, 999), 'UTC', 'До периода'],
            [Date.UTC(2026, 10, 27), 'UTC', null],
            [sameTime, 'Asia/Tokyo', 'Первая строка\nВторая строка'],
            [sameTime, 'Asia/Tokyo', '0'],
            [Date.UTC(2026, 10, 27, 23, 30, 15, 123), 'Asia/Tokyo', null],
            [Date.UTC(2026, 10, 29, 15), 'Asia/Tokyo', 'После периода'],
        ];

        try {
            await Promise.all(rows.map(([occurredAtMs, timeZone, comment], index) => seizures.create({
                ...captureMoment(occurredAtMs, timeZone),
                id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
                createdAtMs: nowMs,
                nowMs,
                comment,
            })));

            const currentTime = Date.UTC(2026, 10, 29, 2);
            const todayInLosAngeles = localDateAt(currentTime, 'America/Los_Angeles');
            const todayInTokyo = localDateAt(currentTime, 'Asia/Tokyo');
            const range = { from: '2026-11-27', to: '2026-11-29' };
            const filter: PeriodFilter = { kind: 'custom', ...range };
            const days = [
                {
                    date: '2026-11-29',
                    entries: [{ time: '23:59', comment: '0' }, { time: '23:59', comment: 'Первая строка\nВторая строка' }],
                },
                { date: '2026-11-28', entries: [{ time: '08:30', comment: null }] },
                { date: '2026-11-27', entries: [{ time: '00:00', comment: null }] },
            ];
            const snapshot = {
                range, periodLabel: '27.11.2026 — 29.11.2026', totalEntries: 4, daysWithSeizures: 3, days,
            };

            expect(await readReport(seizures, filter, todayInLosAngeles)).toEqual(snapshot);
            expect(await readReport(seizures, filter, todayInTokyo)).toEqual(snapshot);
            expect((await readReport(seizures, { kind: 'today' }, todayInLosAngeles)).days).toEqual([days[1]]);
            expect((await readReport(seizures, { kind: 'today' }, todayInTokyo)).days).toEqual([days[0]]);
            expect((await readReport(seizures, { kind: 'all' }, todayInLosAngeles)).days.map(({ date }) => date))
                .toEqual(['2026-11-30', '2026-11-29', '2026-11-28', '2026-11-27', '2026-11-26']);
        } finally {
            await database.close();
        }
    });
});
