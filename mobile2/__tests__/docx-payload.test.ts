import { describe, expect, it } from 'vitest';

import type { DateRange } from '@/domain/local-types';
import { toDocxPayload } from '@/features/report/docx-payload';
import type { ReportSnapshot } from '@/features/report/report-snapshot';

describe('DOCX payload', () => {
    it('uses the snapshot order, times, and plain-text comments', () => {
        const snapshot: ReportSnapshot = {
            range: { from: '2026-11-22', to: '2026-11-28' },
            periodLabel: '22.11.2026 — 28.11.2026',
            totalEntries: 3,
            daysWithSeizures: 2,
            days: [
                {
                    date: '2026-11-28',
                    entries: [
                        { time: '23:59', comment: '0' },
                        { time: '08:30', comment: 'Первая строка & <…>\nВторая строка 🌿' },
                    ],
                },
                { date: '2026-11-22', entries: [{ time: '00:00', comment: null }] },
            ],
        };

        expect(toDocxPayload(snapshot)).toEqual({
            suggestedName: 'Дневник приступов 2026-11-22 — 2026-11-28.docx',
            paragraphs: [
                { kind: 'heading', text: 'Отчёт о приступах' },
                { kind: 'body', text: '22.11.2026 — 28.11.2026' },
                { kind: 'body', text: 'Приступов: 3' },
                { kind: 'body', text: 'Дней с приступами: 2' },
                { kind: 'day', text: '28.11.2026' },
                { kind: 'body', text: '23:59 0' },
                { kind: 'body', text: '08:30 Первая строка & <…>\nВторая строка 🌿' },
                { kind: 'day', text: '22.11.2026' },
                { kind: 'body', text: '00:00' },
            ],
        });
    });

    it.each<{ range: DateRange; periodLabel: string; suggestedName: string }>([
        { range: {}, periodLabel: 'Весь журнал', suggestedName: 'Дневник приступов — весь журнал.docx' },
        {
            range: { from: '2026-11-28', to: '2026-11-28' },
            periodLabel: '28.11.2026',
            suggestedName: 'Дневник приступов 2026-11-28.docx',
        },
    ])('names an empty report for $periodLabel and explains both zero totals', ({ range, periodLabel, suggestedName }) => {
        expect(toDocxPayload({ range, periodLabel, totalEntries: 0, daysWithSeizures: 0, days: [] })).toEqual({
            suggestedName,
            paragraphs: [
                { kind: 'heading', text: 'Отчёт о приступах' },
                { kind: 'body', text: periodLabel },
                { kind: 'body', text: 'Приступов: 0' },
                { kind: 'body', text: 'Дней с приступами: 0' },
                { kind: 'body', text: 'За выбранный период приступов нет.' },
            ],
        });
    });
});
