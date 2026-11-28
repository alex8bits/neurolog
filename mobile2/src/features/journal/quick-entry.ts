import { captureMoment } from '@/domain/local-time';
import type { CreateSeizureInput, LocalSeizure } from '@/domain/local-types';
import type { DeviceTimeSnapshot } from '@/platform/device-time';

export type QuickEntryState =
    | { status: 'idle' | 'saving' | 'time_error' | 'write_error' }
    | { status: 'saved'; seizure: LocalSeizure };

interface QuickEntryDependencies {
    readTime: () => DeviceTimeSnapshot;
    newId: () => string;
    create: (input: CreateSeizureInput) => Promise<LocalSeizure>;
    onCommit: () => void;
}

export function createQuickEntry(
    { readTime, newId, create, onCommit }: QuickEntryDependencies,
    publish: (state: QuickEntryState) => void,
) {
    let saving = false;
    let attempt: CreateSeizureInput | undefined;

    return async function record(): Promise<void> {
        if (saving) {
            return;
        }

        saving = true;
        publish({ status: 'saving' });

        try {
            if (!attempt) {
                const { nowMs, timeZone } = readTime();
                attempt = {
                    ...captureMoment(nowMs, timeZone),
                    id: newId(),
                    nowMs,
                    createdAtMs: nowMs,
                    comment: null,
                };
            }

            const seizure = await create(attempt);
            attempt = undefined;
            onCommit();
            publish({ status: 'saved', seizure });
        } catch {
            publish({ status: attempt ? 'write_error' : 'time_error' });
        } finally {
            saving = false;
        }
    };
}
