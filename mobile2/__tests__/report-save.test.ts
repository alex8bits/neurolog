import { describe, expect, it, vi } from 'vitest';

import type { DocxPayload } from '@/features/report/docx-payload';
import { createReportSave } from '@/features/report/report-save';
import type { ReportSnapshot } from '@/features/report/report-snapshot';

import { SaveDocxError } from '../modules/report-docx';
import type { SaveDocxResult } from '../modules/report-docx';

vi.mock('expo', () => ({ requireNativeModule: vi.fn() }));

const populated: ReportSnapshot = {
    range: { from: '2026-11-22', to: '2026-11-28' },
    periodLabel: '22.11.2026 — 28.11.2026',
    totalEntries: 2,
    daysWithSeizures: 1,
    days: [{
        date: '2026-11-28',
        entries: [{ time: '08:14', comment: '0' }, { time: '09:48', comment: null }],
    }],
};

const empty: ReportSnapshot = {
    range: { from: '2026-11-21', to: '2026-11-21' },
    periodLabel: '21.11.2026',
    totalEntries: 0,
    daysWithSeizures: 0,
    days: [],
};

function setup() {
    const publish = vi.fn();
    const bridge = vi.fn<(payload: DocxPayload) => Promise<SaveDocxResult>>();
    const save = createReportSave(bridge, publish);

    return { bridge, publish, save };
}

describe('report save action', () => {
    it('captures the current report synchronously and holds its payload through a period change', async () => {
        const { bridge, publish, save } = setup();
        const dialog = Promise.withResolvers<SaveDocxResult>();
        bridge.mockReturnValueOnce(dialog.promise);
        let visibleSnapshot = populated;
        const pending = save(visibleSnapshot);
        visibleSnapshot = empty;
        await save(visibleSnapshot);

        expect(bridge).toHaveBeenCalledExactlyOnceWith({
            suggestedName: 'Дневник приступов 2026-11-22 — 2026-11-28.docx',
            paragraphs: [
                { kind: 'heading', text: 'Отчёт о приступах' },
                { kind: 'body', text: '22.11.2026 — 28.11.2026' },
                { kind: 'body', text: 'Приступов: 2' },
                { kind: 'body', text: 'Дней с приступами: 1' },
                { kind: 'day', text: '28.11.2026' },
                { kind: 'body', text: '08:14 0' },
                { kind: 'body', text: '09:48' },
            ],
        });
        expect(publish.mock.calls).toEqual([[{ status: 'saving' }]]);

        dialog.resolve({ status: 'saved', displayName: 'Дневник (1).docx' });
        await pending;
        expect(publish).toHaveBeenLastCalledWith({ status: 'saved', displayName: 'Дневник (1).docx' });
    });

    it('returns to idle on cancellation and can then save an empty period', async () => {
        const { bridge, publish, save } = setup();
        bridge.mockResolvedValueOnce({ status: 'cancelled' })
            .mockResolvedValueOnce({ status: 'saved', displayName: 'Пустой отчёт.docx' });
        await save(populated);
        expect(publish.mock.calls).toEqual([[{ status: 'saving' }], [{ status: 'idle' }]]);

        await save(empty);
        expect(bridge).toHaveBeenLastCalledWith({
            suggestedName: 'Дневник приступов 2026-11-21.docx',
            paragraphs: [
                { kind: 'heading', text: 'Отчёт о приступах' },
                { kind: 'body', text: '21.11.2026' },
                { kind: 'body', text: 'Приступов: 0' },
                { kind: 'body', text: 'Дней с приступами: 0' },
                { kind: 'body', text: 'За выбранный период приступов нет.' },
            ],
        });
        expect(publish).toHaveBeenLastCalledWith({ status: 'saved', displayName: 'Пустой отчёт.docx' });
    });

    it('suggests a system folder after rejection and retries with the newly visible snapshot', async () => {
        const { bridge, publish, save } = setup();
        bridge.mockRejectedValueOnce(new SaveDocxError('destination_rejected'))
            .mockResolvedValueOnce({ status: 'saved', displayName: 'Новый отчёт.docx' });
        await save(populated);
        expect(publish).toHaveBeenLastCalledWith({
            status: 'error',
            message: expect.stringContaining('«Загрузки»'),
        });

        await save(empty);
        expect(bridge).toHaveBeenLastCalledWith(expect.objectContaining({
            suggestedName: 'Дневник приступов 2026-11-21.docx',
        }));
        expect(publish).toHaveBeenLastCalledWith({ status: 'saved', displayName: 'Новый отчёт.docx' });
    });

    it('shows a generic message when the error is unknown', async () => {
        const { bridge, publish, save } = setup();
        bridge.mockImplementationOnce(() => {
            throw new Error('unexpected detail');
        });

        await save(populated);
        expect(publish).toHaveBeenLastCalledWith({
            status: 'error',
            message: 'Не удалось создать отчёт DOCX.',
        });
    });
});
