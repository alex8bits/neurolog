import { Temporal } from '@js-temporal/polyfill';

import { LocalDataError } from './local-types';
import type { StoredMoment } from './local-types';

const IANA_NAME = /^[A-Za-z_][A-Za-z0-9_+.-]*(\/[A-Za-z_][A-Za-z0-9_+.-]*)*$/;
const MANUAL_TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const SECONDS_PER_DAY = 86_400;
const FUTURE_LIMIT_MS = 300_000;

interface ManualMoment {
    localDate: string;
    localTime: string;
    timeZone: string;
}

/** Принимает существующие даты с годом от 0001 до 9999 в формате YYYY-MM-DD. */
export function isYmd(value: unknown): value is string {
    if (typeof value !== 'string' || value.length !== 10) {
        return false;
    }

    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

    if (match === null) {
        return false;
    }

    const [, yearPart, monthPart, dayPart] = match;
    const year = Number(yearPart);
    const month = Number(monthPart);
    const day = Number(dayPart);

    if (year < 1) {
        return false;
    }

    const date = new Date(0);
    date.setUTCFullYear(year, month - 1, day);

    return (
        date.getUTCFullYear() === year &&
        date.getUTCMonth() === month - 1 &&
        date.getUTCDate() === day
    );
}

export function assertLocalDate(value: unknown): asserts value is string {
    if (!isYmd(value)) {
        throw new LocalDataError('validation', 'date');
    }
}

function isTimeZoneName(value: unknown): value is string {
    return typeof value === 'string' && IANA_NAME.test(value);
}

export function assertTimeZone(value: unknown): asserts value is string {
    if (!isTimeZoneName(value)) {
        throw new LocalDataError('validation', 'time_zone');
    }

    try {
        const instant = Temporal.Instant.fromEpochMilliseconds(0);
        const { timeZoneId } = instant.toZonedDateTimeISO(value);

        // Temporal проверяет устаревшие псевдонимы ICU с учётом регистра.
        if (timeZoneId !== value) {
            instant.toZonedDateTimeISO(timeZoneId);
        }
    } catch {
        throw new LocalDataError('validation', 'time_zone');
    }
}

function zonedMomentAt(occurredAtMs: number, timeZone: string): Temporal.ZonedDateTime {
    assertTimeZone(timeZone);

    if (!Number.isSafeInteger(occurredAtMs) || Number.isNaN(new Date(occurredAtMs).getTime())) {
        throw new LocalDataError('validation', 'stored_moment');
    }

    return Temporal.Instant.fromEpochMilliseconds(occurredAtMs).toZonedDateTimeISO(timeZone);
}

function localDateOf(moment: Temporal.ZonedDateTime): string {
    const localDate = moment.toPlainDate().toString();
    assertLocalDate(localDate);

    return localDate;
}

export function localDateAt(nowMs: number, timeZone: string): string {
    return localDateOf(zonedMomentAt(nowMs, timeZone));
}

function toStoredMoment(moment: Temporal.ZonedDateTime, timeZone: string): StoredMoment {
    return {
        occurredAtMs: moment.epochMilliseconds,
        localDate: localDateOf(moment),
        localTime: moment.toPlainTime().toString({ fractionalSecondDigits: 3 }),
        utcOffsetSeconds: moment.offsetNanoseconds / 1_000_000_000,
        timeZone,
    };
}

export function captureMoment(occurredAtMs: number, timeZone: string): StoredMoment {
    return toStoredMoment(zonedMomentAt(occurredAtMs, timeZone), timeZone);
}

/** Варианты повторяющегося часа идут в порядке абсолютного времени. */
export function resolveManualMoment({
    localDate,
    localTime,
    timeZone,
}: ManualMoment): [StoredMoment] | [StoredMoment, StoredMoment] {
    assertLocalDate(localDate);

    if (typeof localTime !== 'string' || !MANUAL_TIME.test(localTime)) {
        throw new LocalDataError('validation', 'time');
    }

    assertTimeZone(timeZone);

    const requested = Temporal.PlainDateTime.from(`${localDate}T${localTime}`);
    const earlier = requested.toZonedDateTime(timeZone, { disambiguation: 'earlier' });
    const later = requested.toZonedDateTime(timeZone, { disambiguation: 'later' });
    const earlierMatches = requested.equals(earlier.toPlainDateTime());
    const laterMatches = requested.equals(later.toPlainDateTime());

    if (earlierMatches) {
        const first = toStoredMoment(earlier, timeZone);

        if (laterMatches && !earlier.equals(later)) {
            return [first, toStoredMoment(later, timeZone)];
        }

        return [first];
    }

    if (laterMatches) {
        return [toStoredMoment(later, timeZone)];
    }

    throw new LocalDataError('validation', 'skipped_time');
}

export function assertStoredMoment({
    occurredAtMs,
    localDate,
    localTime,
    utcOffsetSeconds,
    timeZone,
}: StoredMoment): void {
    if (
        !Number.isSafeInteger(occurredAtMs) ||
        typeof localDate !== 'string' ||
        typeof localTime !== 'string' ||
        !Number.isInteger(utcOffsetSeconds) ||
        Math.abs(utcOffsetSeconds) >= SECONDS_PER_DAY ||
        !isTimeZoneName(timeZone)
    ) {
        throw new LocalDataError('validation', 'stored_moment');
    }

    // Согласованность полей определяется смещением, сохранённым при записи.
    const localMoment = new Date(occurredAtMs + utcOffsetSeconds * 1_000);
    const year = localMoment.getUTCFullYear();

    if (
        !(year >= 1 && year <= 9999) ||
        localMoment.toISOString() !== `${localDate}T${localTime}Z`
    ) {
        throw new LocalDataError('validation', 'stored_moment');
    }
}

export function assertNotTooFarInFuture(occurredAtMs: number, nowMs: number): void {
    if (!Number.isSafeInteger(occurredAtMs) || !Number.isSafeInteger(nowMs)) {
        throw new LocalDataError('validation', 'stored_moment');
    }

    if (occurredAtMs - nowMs > FUTURE_LIMIT_MS) {
        throw new LocalDataError('validation', 'future_moment');
    }
}
