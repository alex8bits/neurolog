import type { DateRange } from '@/domain/local-types';
import { formatReportDate } from '@/features/report/report-snapshot';
import type { ReportSnapshot } from '@/features/report/report-snapshot';

export const REPORT_TOTAL_ENTRIES_LABEL = 'Приступов';
export const REPORT_DAYS_WITH_SEIZURES_LABEL = 'Дней с приступами';
export const REPORT_EMPTY_MESSAGE = 'За выбранный период приступов нет.';

export interface DocxParagraph {
    kind: 'heading' | 'day' | 'body';
    text: string;
}

export interface DocxPayload {
    suggestedName: string;
    paragraphs: readonly DocxParagraph[];
}

function suggestedFileName({ from, to }: Readonly<DateRange>): string {
    if (from === undefined || to === undefined) {
        return 'Дневник приступов — весь журнал.docx';
    }

    const period = from === to ? from : `${from} — ${to}`;

    return `Дневник приступов ${period}.docx`;
}

export function toDocxPayload(snapshot: ReportSnapshot): DocxPayload {
    const paragraphs: DocxParagraph[] = [
        { kind: 'heading', text: 'Отчёт о приступах' },
        { kind: 'body', text: snapshot.periodLabel },
        { kind: 'body', text: `${REPORT_TOTAL_ENTRIES_LABEL}: ${snapshot.totalEntries}` },
        { kind: 'body', text: `${REPORT_DAYS_WITH_SEIZURES_LABEL}: ${snapshot.daysWithSeizures}` },
    ];

    if (snapshot.days.length === 0) {
        paragraphs.push({ kind: 'body', text: REPORT_EMPTY_MESSAGE });
    }

    for (const { date, entries } of snapshot.days) {
        paragraphs.push({ kind: 'day', text: formatReportDate(date) });

        for (const { time, comment } of entries) {
            paragraphs.push({ kind: 'body', text: comment ? `${time} ${comment}` : time });
        }
    }

    return { suggestedName: suggestedFileName(snapshot.range), paragraphs };
}
