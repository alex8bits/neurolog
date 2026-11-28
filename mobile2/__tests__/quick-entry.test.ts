import { describe, expect, it, vi } from 'vitest';

import type { CreateSeizureInput, LocalSeizure } from '@/domain/local-types';
import { createQuickEntry } from '@/features/journal/quick-entry';

const beforeMidnight = Date.parse('2026-11-27T16:59:59.987Z');

function setup() {
    const publish = vi.fn();
    const readTime = vi.fn(() => ({ nowMs: beforeMidnight, timeZone: 'Asia/Novosibirsk' }));
    const newId = vi.fn(() => '00000000-0000-4000-a000-000000000001');
    const onCommit = vi.fn();
    const create = vi.fn(async (input: CreateSeizureInput): Promise<LocalSeizure> => input);
    const record = createQuickEntry({ readTime, newId, create, onCommit }, publish);

    return { record, publish, readTime, newId, create, onCommit };
}

describe('quick entry', () => {
    it('starts only on press, captures before midnight and ignores a second press in flight', async () => {
        const { record, publish, readTime, create, onCommit } = setup();
        const commit = Promise.withResolvers<LocalSeizure>();
        create.mockReturnValueOnce(commit.promise);
        expect(create).not.toHaveBeenCalled();
        const saving = record();
        const [input] = create.mock.calls[0];
        expect(input).toMatchObject({
            localDate: '2026-11-27', localTime: '23:59:59.987', nowMs: beforeMidnight,
            createdAtMs: beforeMidnight, occurredAtMs: beforeMidnight, comment: null,
        });
        readTime.mockReturnValue({ nowMs: beforeMidnight + 500, timeZone: 'Asia/Novosibirsk' });
        await record();
        expect(create).toHaveBeenCalledTimes(1);
        expect(publish.mock.calls).toEqual([[{ status: 'saving' }]]);
        expect(onCommit).not.toHaveBeenCalled();
        commit.resolve(input);
        await saving;
        expect(onCommit).toHaveBeenCalledTimes(1);
        expect(publish).toHaveBeenLastCalledWith({ status: 'saved', seizure: input });
    });

    it('retries a write with the same input and takes a new snapshot for the next action', async () => {
        const { record, readTime, newId, create, onCommit, publish } = setup();
        create.mockRejectedValueOnce(new Error());
        await record();
        expect(onCommit).not.toHaveBeenCalled();
        expect(publish).toHaveBeenLastCalledWith({ status: 'write_error' });
        readTime.mockReturnValue({ nowMs: beforeMidnight + 500, timeZone: 'UTC' });
        await record();
        expect(create.mock.calls[1][0]).toBe(create.mock.calls[0][0]);
        expect(readTime).toHaveBeenCalledTimes(1);
        expect(newId).toHaveBeenCalledTimes(1);
        await record();
        expect(newId).toHaveBeenCalledTimes(2);
        expect(create.mock.calls[2][0].timeZone).toBe('UTC');
    });

    it('can take a fresh snapshot after a time zone error', async () => {
        const { record, readTime, create, publish } = setup();
        readTime.mockImplementationOnce(() => {
            throw new Error();
        });
        await record();
        expect(publish).toHaveBeenLastCalledWith({ status: 'time_error' });
        expect(create).not.toHaveBeenCalled();
        await record();
        expect(create).toHaveBeenCalledTimes(1);
    });
});
