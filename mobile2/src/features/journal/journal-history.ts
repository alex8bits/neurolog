import { Temporal } from '@js-temporal/polyfill';

import type { LocalSeizure, SeizureRepository } from '@/domain/local-types';
import { periodToRange } from '@/utils/period';
import type { PeriodFilter } from '@/utils/period';

export interface CalendarDay {
    date: string;
    count: number;
    future: boolean;
}

export function groupSeizures(rows: LocalSeizure[]) {
    const groups: { title: string; data: LocalSeizure[] }[] = [];

    for (const row of rows) {
        const group = groups.at(-1);

        if (group?.title === row.localDate) {
            group.data.push(row);
        } else {
            groups.push({ title: row.localDate, data: [row] });
        }
    }

    return groups;
}

export function buildCalendar(rows: LocalSeizure[], today: string) {
    const counts = new Map<string, number>();

    for (const { localDate } of rows) {
        counts.set(localDate, (counts.get(localDate) ?? 0) + 1);
    }

    const current = Temporal.PlainDate.from(today);
    const monday = current.subtract({ days: current.dayOfWeek - 1 });
    const monthStart = current.subtract({ days: 29 });

    function daysFrom(start: Temporal.PlainDate, length: number): CalendarDay[] {
        return Array.from({ length }, (_, index) => {
            const date = start.add({ days: index }).toString();

            return { date, count: counts.get(date) ?? 0, future: date > today };
        });
    }

    return { week: daysFrom(monday, 7), month: daysFrom(monthStart, 30) };
}

export async function readJournal(seizures: SeizureRepository, filter: PeriodFilter, today: string) {
    const range = periodToRange(filter, today);
    const calendarRange = periodToRange({ kind: 'last30' }, today);
    const history = await seizures.list(range);
    const sameRange = range.from === calendarRange.from && range.to === calendarRange.to;
    const activity = sameRange ? history : await seizures.list(calendarRange);

    return { groups: groupSeizures(history), calendar: buildCalendar(activity, today) };
}
