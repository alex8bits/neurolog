import { assertNotTooFarInFuture, resolveManualMoment } from '@/domain/local-time';
import { LocalDataError } from '@/domain/local-types';
import type { CreateSeizureInput, LocalSeizure, SeizureRepository, StoredMoment } from '@/domain/local-types';

interface SeizureDraft {
    localDate: string;
    localTime: string;
    timeZone: string;
    comment: string;
    utcOffsetSeconds: number | null;
}

interface SaveDependencies {
    now: () => number;
    newId: () => string;
    repository: Pick<SeizureRepository, 'create' | 'update'>;
}

type SaveResult =
    | { status: 'choose_offset'; offsets: [number, number] }
    | { status: 'committed' };

export const COMMENT_LIMIT = 2_000;

export function seizureDraftFromMoment(moment: StoredMoment, comment: string | null = null): SeizureDraft {
    return {
        localDate: moment.localDate,
        localTime: moment.localTime.slice(0, 5),
        timeZone: moment.timeZone,
        comment: comment ?? '',
        utcOffsetSeconds: null,
    };
}

export function formatUtcOffset(offset: number): string {
    const absolute = Math.abs(offset);
    const sign = offset < 0 ? '-' : '+';
    const hours = String(Math.floor(absolute / 3_600)).padStart(2, '0');
    const minutes = String(Math.floor(absolute / 60) % 60).padStart(2, '0');
    const seconds = absolute % 60;
    const suffix = seconds === 0 ? '' : `:${String(seconds).padStart(2, '0')}`;

    return `UTC${sign}${hours}:${minutes}${suffix}`;
}

export function createSeizureSaver({ now, newId, repository }: SaveDependencies) {
    let attempt: { draft: SeizureDraft; input: CreateSeizureInput } | undefined;

    return async function save(draft: SeizureDraft, original: LocalSeizure | null): Promise<SaveResult> {
        // A form field edit replaces the draft, while an explicit retry keeps it.
        if (!original && attempt?.draft === draft) {
            await repository.create(attempt.input);
            attempt = undefined;

            return { status: 'committed' };
        }

        attempt = undefined;
        const comment = draft.comment.trim() || null;

        if (comment !== null && Array.from(comment).length > COMMENT_LIMIT) {
            throw new LocalDataError('validation');
        }

        if (original && draft.localDate === original.localDate && draft.localTime === original.localTime.slice(0, 5)) {
            await repository.update(original.id, { comment });

            return { status: 'committed' };
        }

        const [earlier, later] = resolveManualMoment(draft);

        if (later && draft.utcOffsetSeconds !== earlier.utcOffsetSeconds && draft.utcOffsetSeconds !== later.utcOffsetSeconds) {
            return { status: 'choose_offset', offsets: [earlier.utcOffsetSeconds, later.utcOffsetSeconds] };
        }

        const moment = later?.utcOffsetSeconds === draft.utcOffsetSeconds ? later : earlier;
        const nowMs = now();
        assertNotTooFarInFuture(moment.occurredAtMs, nowMs);

        if (original) {
            await repository.update(original.id, { comment, moment, nowMs });
        } else {
            const input = { ...moment, id: newId(), comment, createdAtMs: nowMs, nowMs };
            attempt = { draft, input };
            await repository.create(input);
            attempt = undefined;
        }

        return { status: 'committed' };
    };
}

export type { SeizureDraft };
