import { toDocxPayload } from '@/features/report/docx-payload';
import type { DocxPayload } from '@/features/report/docx-payload';
import type { ReportSnapshot } from '@/features/report/report-snapshot';

import { SaveDocxError } from '../../../modules/report-docx';
import type { SaveDocxErrorCode, SaveDocxResult } from '../../../modules/report-docx';

export type ReportSaveState =
    | { status: 'idle' | 'saving' }
    | { status: 'saved'; displayName: string }
    | { status: 'error'; message: string };

const errorMessages: Record<SaveDocxErrorCode, string> = {
    generation_failed: 'Не удалось создать отчёт DOCX.',
    unavailable: 'Системный диалог сохранения недоступен.',
    destination_rejected: 'Выберите системную папку «Загрузки» или папку во внутренней памяти устройства.',
    write_failed: 'Не удалось записать файл DOCX.',
};

export function createReportSave(
    saveDocx: (payload: DocxPayload) => Promise<SaveDocxResult>,
    publish: (state: ReportSaveState) => void,
) {
    let saving = false;

    return async function save(snapshot: ReportSnapshot): Promise<void> {
        if (saving) {
            return;
        }

        saving = true;
        publish({ status: 'saving' });

        try {
            const result = await saveDocx(toDocxPayload(snapshot));
            publish(result.status === 'saved' ? result : { status: 'idle' });
        } catch (error) {
            const code = error instanceof SaveDocxError ? error.code : 'generation_failed';
            publish({ status: 'error', message: errorMessages[code] });
        } finally {
            saving = false;
        }
    };
}
