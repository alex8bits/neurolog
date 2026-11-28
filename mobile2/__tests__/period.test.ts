import { describe, expect, it } from 'vitest';

import { assertDateRange, isCustomRangeValid, periodToRange } from '@/utils/period';

describe('custom report period', () => {
    it.each([
        ['2026-11-20', '2026-11-28', true],
        ['2026-11-28', '2026-11-28', true],
        ['2026-11-28', '2026-11-20', false],
        ['2024-02-29', '2024-03-01', true],
        ['2026-02-29', '2026-03-01', false],
        ['0000-12-31', '0001-01-01', false],
        ['2026-1-01', '2026-01-01', false],
    ])('checks %s through %s', (from, to, valid) => {
        expect(isCustomRangeValid(from, to)).toBe(valid);
    });
});

describe('calendar ranges', () => {
    it('includes the current day in all bounded presets', () => {
        expect(periodToRange({ kind: 'all' }, '2024-03-02')).toEqual({});
        expect(periodToRange({ kind: 'today' }, '9999-12-31'))
            .toEqual({ from: '9999-12-31', to: '9999-12-31' });
        expect(periodToRange({ kind: 'last7' }, '2024-03-02'))
            .toEqual({ from: '2024-02-25', to: '2024-03-02' });
        expect(periodToRange({ kind: 'last30' }, '2026-01-02'))
            .toEqual({ from: '2025-12-04', to: '2026-01-02' });
    });

    it('validates both partial query ranges and full custom ranges', () => {
        const custom = { from: '2026-11-28', to: '2026-11-28' };
        expect(periodToRange({ kind: 'custom', ...custom }, '2026-11-28')).toEqual(custom);
        expect(() => assertDateRange({ from: '0001-01-01' })).not.toThrow();
        expect(() => assertDateRange({ to: '2026-11-31' }))
            .toThrow(expect.objectContaining({ code: 'validation', issue: 'date' }));
        expect(() => assertDateRange({ from: '2026-11-29', to: '2026-11-28' }))
            .toThrow(expect.objectContaining({ code: 'validation', issue: 'date' }));
    });

    it('reports a calendar shift below the supported years', () => {
        expect(() => periodToRange({ kind: 'last7' }, '0001-01-06'))
            .toThrow(expect.objectContaining({ code: 'validation', issue: 'date' }));
    });
});
