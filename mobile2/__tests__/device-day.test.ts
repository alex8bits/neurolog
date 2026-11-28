import { afterEach, describe, expect, it, vi } from 'vitest';

import { nextDeviceDayCheck, startDeviceDayUpdates } from '@/platform/device-day';

afterEach(() => vi.useRealTimers());

describe('device day check', () => {
    it.each([
        ['2026-03-28T22:59:59.999Z', 'Europe/Berlin', '2026-03-28'],
        ['2026-03-29T21:59:59.999Z', 'Europe/Berlin', '2026-03-29'],
        ['2018-11-04T02:59:59.999Z', 'America/Sao_Paulo', '2018-11-03'],
        ['2009-11-01T03:29:59.999Z', 'America/St_Johns', '2009-10-31'],
    ])('schedules the start of the next day after %s in %s', (timestamp, timeZone, today) => {
        expect(nextDeviceDayCheck({ nowMs: Date.parse(timestamp), timeZone })).toEqual({
            day: { today, timeZone },
            delayMs: 1,
        });
    });

    it('rereads the clock and zone each minute while observing', () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-03-29T12:00:00Z'));
        let timeZone = 'Europe/Berlin';
        const publish = vi.fn();
        const updates = startDeviceDayUpdates(() => ({ nowMs: Date.now(), timeZone }), publish);
        expect(publish).toHaveBeenLastCalledWith({ day: { today: '2026-03-29', timeZone } });

        timeZone = 'Asia/Tokyo';
        vi.advanceTimersByTime(60_000);
        expect(publish).toHaveBeenLastCalledWith({ day: { today: '2026-03-29', timeZone } });

        vi.setSystemTime(new Date('2026-03-31T12:00:00Z'));
        vi.advanceTimersByTime(60_000);
        expect(publish).toHaveBeenLastCalledWith({ day: { today: '2026-03-31', timeZone } });

        updates.stop();
        expect(vi.getTimerCount()).toBe(0);
        vi.advanceTimersByTime(60_000);
        expect(publish).toHaveBeenCalledTimes(3);
    });

    it('publishes a localization error and takes a fresh snapshot on retry', () => {
        vi.useFakeTimers();
        let timeZone = 'Invalid/Zone';
        const publish = vi.fn();
        const nowMs = Date.parse('2026-03-28T23:59:59.999Z');
        const updates = startDeviceDayUpdates(() => ({ nowMs, timeZone }), publish);
        expect(publish).toHaveBeenLastCalledWith({ error: expect.objectContaining({ code: 'validation', issue: 'time_zone' }) });

        timeZone = 'UTC';
        updates.refresh();
        expect(publish).toHaveBeenLastCalledWith({ day: { today: '2026-03-28', timeZone } });
        expect(vi.getTimerCount()).toBe(1);
        updates.stop();
    });
});
