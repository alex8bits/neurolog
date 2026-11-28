import type { DateRange, SeizureRepository } from '@/domain/local-types';
import { groupSeizures } from '@/features/journal/journal-history';
import { periodToRange } from '@/utils/period';
import type { PeriodFilter } from '@/utils/period';

export interface ReportDay {
    readonly date: string;
    readonly entries: readonly { readonly time: string; readonly comment: string | null }[];
}

export interface ReportSnapshot {
    readonly range: Readonly<DateRange>;
    readonly periodLabel: string;
    readonly totalEntries: number;
    readonly daysWithSeizures: number;
    readonly days: readonly ReportDay[];
}

/** Форматирует сохранённую календарную дату YYYY-MM-DD без перевода часового пояса. */
export function formatReportDate(date: string): string {
    const [year, month, day] = date.split('-');

    return `${day}.${month}.${year}`;
}

function formatReportPeriod({ from, to }: DateRange): string {
    if (from === undefined || to === undefined) {
        return 'Весь журнал';
    }

    if (from === to) {
        return formatReportDate(from);
    }

    return `${formatReportDate(from)} — ${formatReportDate(to)}`;
}

export async function readReport(
    seizures: Pick<SeizureRepository, 'list'>,
    filter: PeriodFilter,
    today: string,
): Promise<ReportSnapshot> {
    const range = periodToRange(filter, today);
    const rows = await seizures.list(range);
    const days: ReportDay[] = groupSeizures(rows).map(({ title, data }) => ({
        date: title,
        entries: data.map(({ localTime, comment }) => ({ time: localTime.slice(0, 5), comment })),
    }));

    return {
        range,
        periodLabel: formatReportPeriod(range),
        totalEntries: days.reduce((total, day) => total + day.entries.length, 0),
        daysWithSeizures: days.length,
        days,
    };
}
