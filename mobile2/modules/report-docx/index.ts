import { requireNativeModule } from 'expo';
import type { DocxPayload } from '@/features/report/docx-payload';

export type SaveDocxResult =
    | { status: 'saved'; displayName: string }
    | { status: 'cancelled' };

export type SaveDocxErrorCode =
    | 'generation_failed'
    | 'unavailable'
    | 'destination_rejected'
    | 'write_failed';

export class SaveDocxError extends Error {
    constructor(readonly code: SaveDocxErrorCode) {
        super(code);
        this.name = 'SaveDocxError';
    }
}

interface ReportDocxModule {
    saveDocx(payload: DocxPayload): Promise<SaveDocxResult>;
}

export async function saveDocx(payload: DocxPayload): Promise<SaveDocxResult> {
    let nativeModule: ReportDocxModule;

    try {
        nativeModule = requireNativeModule<ReportDocxModule>('ReportDocx');
    } catch {
        throw new SaveDocxError('unavailable');
    }

    try {
        return await nativeModule.saveDocx(payload);
    } catch (error) {
        if (typeof error === 'object' && error !== null && 'code' in error) {
            switch (error.code) {
                case 'unavailable':
                case 'destination_rejected':
                case 'write_failed':
                    throw new SaveDocxError(error.code);
            }
        }

        throw new SaveDocxError('generation_failed');
    }
}
