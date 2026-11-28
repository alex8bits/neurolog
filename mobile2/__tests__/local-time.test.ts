import { describe, expect, it } from 'vitest';

import {
    assertNotTooFarInFuture,
    assertStoredMoment,
    assertTimeZone,
    captureMoment,
    localDateAt,
    resolveManualMoment,
} from '@/domain/local-time';

describe('local journal moments', () => {
    it('captures milliseconds and uses the explicit zone around midnight', () => {
        const occurredAtMs = Date.parse('2024-02-29T23:00:15.456Z');
        const moment = captureMoment(occurredAtMs, 'Europe/Berlin');

        expect(moment).toEqual({
            occurredAtMs,
            localDate: '2024-03-01',
            localTime: '00:00:15.456',
            utcOffsetSeconds: 3600,
            timeZone: 'Europe/Berlin',
        });
        expect(localDateAt(occurredAtMs, 'Europe/Berlin')).toBe('2024-03-01');
        expect(localDateAt(occurredAtMs, 'America/New_York')).toBe('2024-02-29');
        expect(() => assertStoredMoment(moment)).not.toThrow();
        expect(moment.localDate).toBe('2024-03-01');
    });

    it('retains an offset with a nonzero seconds component', () => {
        const moment = captureMoment(Date.parse('1900-01-01T00:00:00.987Z'), 'Europe/Paris');

        expect(moment.utcOffsetSeconds).toBe(561);
        expect(moment.localTime).toBe('00:09:21.987');
        expect(() => assertStoredMoment(moment)).not.toThrow();
    });

    it('rejects local dates falling outside years 0001 through 9999', () => {
        expect(() => localDateAt(Date.parse('0001-01-01T00:00:00Z'), 'Etc/GMT+1'))
            .toThrow(expect.objectContaining({ code: 'validation', issue: 'date' }));
        expect(() => captureMoment(Date.parse('9999-12-31T23:00:00Z'), 'Etc/GMT-1'))
            .toThrow(expect.objectContaining({ code: 'validation', issue: 'date' }));
    });

    it('resolves a leap-day midnight with zero seconds and milliseconds', () => {
        expect(resolveManualMoment({
            localDate: '2024-02-29',
            localTime: '00:00',
            timeZone: 'UTC',
        })).toEqual([{
            occurredAtMs: Date.parse('2024-02-29T00:00:00.000Z'),
            localDate: '2024-02-29',
            localTime: '00:00:00.000',
            utcOffsetSeconds: 0,
            timeZone: 'UTC',
        }]);
    });

    it('rejects the skipped hour in Berlin', () => {
        expect(() => resolveManualMoment({
            localDate: '2026-03-29',
            localTime: '02:30',
            timeZone: 'Europe/Berlin',
        })).toThrow(expect.objectContaining({ code: 'validation', issue: 'skipped_time' }));
    });

    it('offers the two occurrences of the repeated hour in UTC order', () => {
        const moments = resolveManualMoment({
            localDate: '2026-10-25',
            localTime: '02:30',
            timeZone: 'Europe/Berlin',
        });

        expect(moments.map(({ occurredAtMs, utcOffsetSeconds }) => [occurredAtMs, utcOffsetSeconds]))
            .toEqual([
                [Date.parse('2026-10-25T00:30:00Z'), 7200],
                [Date.parse('2026-10-25T01:30:00Z'), 3600],
            ]);
        expect(moments.map(({ localDate, localTime }) => [localDate, localTime])).toEqual([
            ['2026-10-25', '02:30:00.000'],
            ['2026-10-25', '02:30:00.000'],
        ]);
    });

    it.each([
        [{ localDate: '2026-02-29' }, 'date'],
        [{ localTime: '24:00' }, 'time'],
        [{ localTime: '12:30:00' }, 'time'],
        [{ timeZone: 'Unknown/Zone' }, 'time_zone'],
        [{ timeZone: '+01:00' }, 'time_zone'],
    ])('distinguishes an invalid manual input %j', (changes, issue) => {
        expect(() => resolveManualMoment({
            localDate: '2026-11-28',
            localTime: '02:30',
            timeZone: 'Europe/Berlin',
            ...changes,
        })).toThrow(expect.objectContaining({ code: 'validation', issue }));
    });

    it.each(['PST', 'pst'])('rejects the ICU abbreviation %s as a time zone', (timeZone) => {
        const error = expect.objectContaining({ code: 'validation', issue: 'time_zone' });

        expect(() => assertTimeZone(timeZone)).toThrow(error);
        expect(() => captureMoment(Date.parse('2026-11-28T00:00:00Z'), timeZone)).toThrow(error);
        expect(() => resolveManualMoment({
            localDate: '2026-11-28',
            localTime: '00:00',
            timeZone,
        })).toThrow(error);
    });

    it('checks consistency against the saved offset independently of current zone rules', () => {
        const occurredAtMs = Date.parse('2026-11-27T22:30:00.100Z');
        const moment = {
            occurredAtMs,
            localDate: '2026-11-28',
            localTime: '00:30:00.100',
            utcOffsetSeconds: 7200,
            timeZone: 'Europe/Berlin',
        };

        expect(localDateAt(occurredAtMs, moment.timeZone)).toBe('2026-11-27');
        expect(() => assertStoredMoment(moment)).not.toThrow();
        expect(() => assertStoredMoment({ ...moment, utcOffsetSeconds: 3600 }))
            .toThrow(expect.objectContaining({ code: 'validation', issue: 'stored_moment' }));
    });

    it('allows exactly five minutes in the future', () => {
        const nowMs = Date.parse('2026-11-28T00:00:00Z');

        expect(() => assertNotTooFarInFuture(nowMs + 300_000, nowMs)).not.toThrow();
        expect(() => assertNotTooFarInFuture(nowMs + 300_001, nowMs))
            .toThrow(expect.objectContaining({ code: 'validation', issue: 'future_moment' }));
    });
});
