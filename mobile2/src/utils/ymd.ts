/** Преобразует календарную дату YYYY-MM-DD в локальную полночь. */
export function parseYmdLocal(ymd: string): Date {
    const [year, month, day] = ymd.split('-').map(Number);
    const date = new Date(0);
    date.setHours(0, 0, 0, 0);
    date.setFullYear(year, month - 1, day);

    return date;
}
