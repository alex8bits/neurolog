import { Temporal } from '@js-temporal/polyfill';

import { assertLocalDate, isYmd } from '@/domain/local-time';
import { LocalDataError } from '@/domain/local-types';
import type { DateRange } from '@/domain/local-types';

/** Выбранный фильтр; custom-границы хранятся в формате YYYY-MM-DD. */
export type PeriodFilter =
    | { kind: 'all' }
    | { kind: 'today' }
    | { kind: 'last7' }
    | { kind: 'last30' }
    | { kind: 'custom'; from: string; to: string };

/** Равные календарные даты допустимы; обратный диапазон — нет. */
export function isCustomRangeValid(from: string, to: string): boolean {
    return isYmd(from) && isYmd(to) && from <= to;
}

export function assertDateRange({ from, to }: DateRange): void {
    if (
        (from !== undefined && !isYmd(from)) ||
        (to !== undefined && !isYmd(to)) ||
        (from !== undefined && to !== undefined && from > to)
    ) {
        throw new LocalDataError('validation', 'date');
    }
}

const precedingDays = { today: 0, last7: 6, last30: 29 };

export function periodToRange(filter: PeriodFilter, today: string): DateRange {
    if (filter.kind === 'all') {
        return {};
    }

    if (filter.kind === 'custom') {
        const { from, to } = filter;

        if (!isCustomRangeValid(from, to)) {
            throw new LocalDataError('validation', 'date');
        }

        return { from, to };
    }

    assertLocalDate(today);
    const from = Temporal.PlainDate.from(today)
        .subtract({ days: precedingDays[filter.kind] })
        .toString();
    assertLocalDate(from);

    return { from, to: today };
}
