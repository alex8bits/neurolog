import { describe, expect, it, vi } from 'vitest';

import type { LocalSeizure, SeizureRepository } from '@/domain/local-types';
import { readJournal } from '@/features/journal/journal-history';

function seizure(id: string, localDate: string, localTime = '23:30:15.123'): LocalSeizure {
    return { id, localDate, localTime, occurredAtMs: 0, createdAtMs: 0, timeZone: 'Asia/Tokyo', utcOffsetSeconds: 32400, comment: null };
}

describe('journal history and calendar', () => {
    const today = '2026-11-28';
    const todayRows = [seizure('b', today), seizure('a', today, '02:00:00.000')];
    const calendarRows = [...todayRows, seizure('c', '2026-11-01')];
    const oldRow = seizure('old', '2025-02-02');

    function repository() {
        const list = vi.fn<SeizureRepository['list']>()
            .mockResolvedValueOnce(todayRows)
            .mockResolvedValueOnce(calendarRows);

        return { list, create: vi.fn(), update: vi.fn(), delete: vi.fn(), getById: vi.fn() };
    }

    it('keeps the calendar independent and groups in stored order', async () => {
        const db = repository();
        const filtered = await readJournal(db, { kind: 'custom', from: today, to: today }, today);
        expect(db.list.mock.calls).toEqual([[{ from: today, to: today }], [{ from: '2026-10-30', to: today }]]);
        expect(filtered.groups).toEqual([{ title: today, data: todayRows }]);
        expect(filtered.calendar.week.at(-1)).toEqual({ date: '2026-11-29', count: 0, future: true });
        expect(filtered.calendar.month).toHaveLength(30);
        expect(filtered.calendar.month.at(-1)?.count).toBe(2);
        const all = repository();
        all.list.mockReset().mockResolvedValueOnce([...calendarRows, oldRow]).mockResolvedValueOnce(calendarRows);
        const result = await readJournal(all, { kind: 'all' }, today);
        expect(result.groups.at(-1)?.data).toEqual([oldRow]);
        expect(result.calendar).toEqual(filtered.calendar);
    });

    it('reuses the matching 30-day range and fills empty calendar days', async () => {
        const db = repository();
        db.list.mockReset().mockResolvedValueOnce([]);
        const result = await readJournal(db, { kind: 'last30' }, today);
        expect(db.list).toHaveBeenCalledTimes(1);
        expect(result.groups).toEqual([]);
        expect(result.calendar.month.map(({ count }) => count)).toEqual(Array(30).fill(0));
    });
});
