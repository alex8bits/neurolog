import { describe, expect, it, vi } from 'vitest';

import { createLocalQuery } from '@/state/local-query';
import { notifyLocalChange, subscribeLocalRevision } from '@/state/local-revisions';

describe('local queries', () => {
    it('discards responses returned out of order, including errors and deleted rows', async () => {
        const first = Promise.withResolvers<string[]>();
        const last = Promise.withResolvers<string[]>();
        const publish = vi.fn();
        const load = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(last.promise);
        const query = createLocalQuery('seizures', load, publish);
        const earlier = query.refresh();
        notifyLocalChange('seizures');
        const later = query.refresh();
        last.resolve([]);
        await later;
        first.resolve(['deleted']);
        await earlier;
        expect(publish.mock.calls).toEqual([[{ status: 'ready', data: [] }]]);

        const error = Promise.withResolvers<string[]>();
        load.mockReturnValueOnce(error.promise).mockResolvedValueOnce(['fresh']);
        const stale = query.refresh();
        await query.refresh();
        error.reject(new Error());
        await stale;
        expect(publish).toHaveBeenCalledTimes(2);
        expect(publish).toHaveBeenLastCalledWith({ status: 'ready', data: ['fresh'] });
    });

    it('drops a combined result invalidated between its reads and a response after blur', async () => {
        const history = Promise.withResolvers<string[]>();
        const calendar = Promise.withResolvers<number[]>();
        const publish = vi.fn();
        const query = createLocalQuery('seizures', async () => ({
            history: await history.promise,
            calendar: await calendar.promise,
        }), publish);
        const pending = query.refresh();
        history.resolve(['old']);
        await Promise.resolve();
        notifyLocalChange('seizures');
        calendar.resolve([0]);
        await pending;
        expect(publish).not.toHaveBeenCalled();

        const afterBlur = query.refresh();
        query.invalidate();
        await afterBlur;
        expect(publish).not.toHaveBeenCalled();
    });

    it('publishes a current error, supports retry and isolates collections', async () => {
        const publish = vi.fn();
        const load = vi.fn().mockRejectedValueOnce(new Error()).mockResolvedValueOnce([]);
        const query = createLocalQuery('medications', load, publish);
        const listener = vi.fn();
        const unsubscribe = subscribeLocalRevision('medications', listener);
        await query.refresh();
        expect(publish).toHaveBeenLastCalledWith({ status: 'error' });
        const retry = query.refresh();
        notifyLocalChange('seizures');
        await retry;
        expect(listener).not.toHaveBeenCalled();
        expect(publish).toHaveBeenLastCalledWith({ status: 'ready', data: [] });
        unsubscribe();
    });
});
