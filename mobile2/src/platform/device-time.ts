import { getCalendars } from 'expo-localization';
import { assertTimeZone } from '@/domain/local-time';
import { LocalDataError } from '@/domain/local-types';

export interface DeviceTimeSnapshot {
    nowMs: number;
    timeZone: string;
}

export function readDeviceTimeSnapshot(): DeviceTimeSnapshot {
    const nowMs = Date.now();
    let timeZone: string | null | undefined;

    try {
        timeZone = getCalendars()[0]?.timeZone;
    } catch {
        throw new LocalDataError('validation', 'time_zone');
    }

    assertTimeZone(timeZone);

    return { nowMs, timeZone };
}
