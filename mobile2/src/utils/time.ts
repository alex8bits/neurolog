/** Локальный форматтер календарной даты для фильтра периода. */

const pad = (part: number) => String(part).padStart(2, '0');

/** Локальную дату возвращает как YYYY-MM-DD без преобразования часового пояса. */
export function formatYmd(date: Date): string {
    const year = String(date.getFullYear()).padStart(4, '0');

    return `${year}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
