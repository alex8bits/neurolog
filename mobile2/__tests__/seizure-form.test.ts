import { describe, expect, it, vi } from 'vitest';

import { captureMoment } from '@/domain/local-time';
import type { CreateSeizureInput, LocalSeizure, SeizureChanges } from '@/domain/local-types';
import { createSeizureSaver, formatUtcOffset, seizureDraftFromMoment } from '@/features/journal/seizure-form';

const nowMs = Date.parse('2026-11-28T02:00:00Z');
const id = '00000000-0000-4000-a000-000000000001';
const nextId = '00000000-0000-4000-a000-000000000002';
const draft = seizureDraftFromMoment(captureMoment(nowMs + 12_345, 'Europe/Berlin'));

function setup() {
    const create = vi.fn(async (input: CreateSeizureInput): Promise<LocalSeizure> => input);
    const update = vi.fn<(id: string, changes: SeizureChanges) => Promise<LocalSeizure>>();
    const now = vi.fn(() => nowMs);
    const newId = vi.fn(() => id);
    const save = createSeizureSaver({ repository: { create, update }, now, newId });

    return { create, update, now, newId, save };
}

describe('manual seizure form', () => {
    it('starts with a local minute and saves a backdated entry in the draft time zone', async () => {
        const { create, save } = setup();
        expect(draft).toMatchObject({ localDate: '2026-11-28', localTime: '03:00', timeZone: 'Europe/Berlin' });

        await expect(save({ ...draft, localDate: '2026-11-21', comment: '  Заметка  ' }, null))
            .resolves.toEqual({ status: 'committed' });
        expect(create).toHaveBeenCalledWith({
            id, createdAtMs: nowMs, nowMs, comment: 'Заметка',
            localDate: '2026-11-21', localTime: '03:00:00.000', timeZone: 'Europe/Berlin',
            occurredAtMs: Date.parse('2026-11-21T02:00:00Z'), utcOffsetSeconds: 3600,
        });
    });

    it.each([
        [7200, 'UTC+02:00', '2026-10-25T00:30:00Z'],
        [3600, 'UTC+01:00', '2026-10-25T01:30:00Z'],
    ])('requires an explicit offset and saves the occurrence with offset %s', async (offset, label, instant) => {
        const { create, newId, save } = setup();
        const repeated = { ...draft, localDate: '2026-10-25', localTime: '02:30' };
        await expect(save(repeated, null)).resolves.toEqual({ status: 'choose_offset', offsets: [7200, 3600] });
        expect(create).not.toHaveBeenCalled();
        expect(newId).not.toHaveBeenCalled();
        expect(formatUtcOffset(offset)).toBe(label);

        await save({ ...repeated, utcOffsetSeconds: offset }, null);
        expect(create).toHaveBeenCalledWith(expect.objectContaining({
            occurredAtMs: Date.parse(instant), utcOffsetSeconds: offset,
        }));
    });

    it('rejects a skipped wall-clock time before creating an attempt', async () => {
        const { create, newId, save } = setup();
        await expect(save({ ...draft, localDate: '2026-03-29', localTime: '02:30' }, null))
            .rejects.toMatchObject({ code: 'validation', issue: 'skipped_time' });
        expect(create).not.toHaveBeenCalled();
        expect(newId).not.toHaveBeenCalled();
    });

    it('clears a comment without rewriting the original repeated-hour moment', async () => {
        const { save, update, now } = setup();
        const original: LocalSeizure = {
            ...captureMoment(Date.parse('2026-10-25T01:30:45.678Z'), 'Europe/Berlin'),
            id, createdAtMs: nowMs, comment: 'Заметка',
        };
        const initial = seizureDraftFromMoment(original, original.comment);
        expect(initial).toMatchObject({ localDate: '2026-10-25', localTime: '02:30', comment: 'Заметка' });

        await save({ ...initial, comment: ' \n ' }, original);
        expect(update).toHaveBeenCalledWith(id, { comment: null });
        expect(now).not.toHaveBeenCalled();
    });

    it('applies the exact five-minute limit in absolute time to a changed moment', async () => {
        const { save, update, now } = setup();
        const original: LocalSeizure = { ...captureMoment(nowMs, 'Europe/Berlin'), id, createdAtMs: nowMs, comment: null };
        const changed = { ...draft, localTime: '03:05' };
        now.mockReturnValueOnce(nowMs - 1);

        await expect(save(changed, original)).rejects.toMatchObject({ code: 'validation', issue: 'future_moment' });
        expect(update).not.toHaveBeenCalled();
        await save(changed, original);
        expect(update).toHaveBeenCalledWith(id, {
            comment: null, nowMs,
            moment: expect.objectContaining({ occurredAtMs: nowMs + 300_000 }),
        });
    });

    it('freezes the id, moment, normalized comment and clock values across an unchanged retry', async () => {
        const { save, create, newId, now } = setup();
        create.mockRejectedValueOnce(new Error('write failed'));
        const attempted = { ...draft, comment: ' Заметка ' };
        await expect(save(attempted, null)).rejects.toThrow('write failed');
        now.mockReturnValue(nowMs - 1_000_000);

        await save(attempted, null);
        expect(create.mock.calls[1][0]).toBe(create.mock.calls[0][0]);
        expect(create.mock.calls[1][0]).toMatchObject({ id, createdAtMs: nowMs, nowMs, comment: 'Заметка' });
        expect(newId).toHaveBeenCalledTimes(1);
        expect(now).toHaveBeenCalledTimes(1);
    });

    it('starts a new attempt after changing the failed draft', async () => {
        const { save, create, newId, now } = setup();
        create.mockRejectedValueOnce(new Error('write failed'));
        await expect(save(draft, null)).rejects.toThrow('write failed');
        newId.mockReturnValue(nextId);
        now.mockReturnValue(nowMs + 500);

        await save({ ...draft, comment: 'Исправлено' }, null);
        expect(create.mock.calls[1][0]).toMatchObject({ id: nextId, createdAtMs: nowMs + 500, comment: 'Исправлено' });
    });

    it('enforces the comment length after trimming and counts Unicode characters', async () => {
        const { save, create } = setup();
        const comment = '🙂'.repeat(2000);
        await expect(save({ ...draft, comment: `${comment}🙂` }, null)).rejects.toMatchObject({ code: 'validation' });
        expect(create).not.toHaveBeenCalled();

        await save({ ...draft, comment: ` ${comment} ` }, null);
        expect(create).toHaveBeenCalledWith(expect.objectContaining({ comment }));
    });
});
