import { Temporal } from '@js-temporal/polyfill';

import { localDateAt } from '@/domain/local-time';
import type { DeviceTimeSnapshot } from '@/platform/device-time';

const RECHECK_INTERVAL_MS = 60_000;

export interface DeviceDay {
    today: string;
    timeZone: string;
}

export function nextDeviceDayCheck({ nowMs, timeZone }: DeviceTimeSnapshot): {
    day: DeviceDay;
    delayMs: number;
} {
    const today = localDateAt(nowMs, timeZone);
    const tomorrow = Temporal.PlainDate.from(today).add({ days: 1 });
    let nextDayMs = tomorrow.toZonedDateTime(timeZone).epochMilliseconds;

    // Перевод часов через полночь может вернуть часы к предыдущей дате.
    if (nextDayMs <= nowMs) {
        nextDayMs = tomorrow.toPlainDateTime().toZonedDateTime(timeZone, {
            disambiguation: 'later',
        }).epochMilliseconds;
    }

    return {
        day: { today, timeZone },
        delayMs: nextDayMs > nowMs ? Math.min(nextDayMs - nowMs, RECHECK_INTERVAL_MS) : RECHECK_INTERVAL_MS,
    };
}

type DeviceDayUpdate = { day: DeviceDay } | { error: unknown };

export function startDeviceDayUpdates(
    readSnapshot: () => DeviceTimeSnapshot,
    publish: (update: DeviceDayUpdate) => void,
): { refresh: () => void; stop: () => void } {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;

    function refresh(): void {
        if (stopped) {
            return;
        }

        clearTimeout(timer);
        let check: ReturnType<typeof nextDeviceDayCheck>;

        try {
            check = nextDeviceDayCheck(readSnapshot());
        } catch (error) {
            timer = setTimeout(refresh, RECHECK_INTERVAL_MS);
            publish({ error });

            return;
        }

        timer = setTimeout(refresh, check.delayMs);
        publish({ day: check.day });
    }

    refresh();

    return {
        refresh,
        stop() {
            stopped = true;
            clearTimeout(timer);
        },
    };
}
