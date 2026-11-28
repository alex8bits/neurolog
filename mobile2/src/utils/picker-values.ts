import { assertLocalDate } from '@/domain/local-time';

export type CalendarInputMode = 'date' | 'time';

const pad = (part: number) => String(part).padStart(2, '0');

/** Date переносит поля в системный пикер и не представляет момент записи. */
export function toPickerDate(mode: CalendarInputMode, value: string): Date {
    const date = new Date(0);

    if (mode === 'date') {
        assertLocalDate(value);
        const [year, month, day] = value.split('-').map(Number);
        date.setUTCFullYear(year, month - 1, day);
    } else {
        const [hours, minutes] = value.split(':').map(Number);
        date.setUTCHours(hours, minutes, 0, 0);
    }

    return date;
}

export function fromPickerDate(mode: CalendarInputMode, date: Date): string {
    if (mode === 'time') {
        return `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;
    }

    const year = String(date.getUTCFullYear()).padStart(4, '0');

    return `${year}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}
