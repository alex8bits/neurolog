import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type { AppStateStatus } from 'react-native';

import { LocalDataError } from '@/domain/local-types';
import { startDeviceDayUpdates } from '@/platform/device-day';
import type { DeviceDay } from '@/platform/device-day';
import { readDeviceTimeSnapshot } from '@/platform/device-time';

type DeviceDayState =
    | { status: 'loading' }
    | ({ status: 'ready' } & DeviceDay)
    | { status: 'error'; message: string; retry: () => void };

export function useDeviceDay(): DeviceDayState {
    const [state, setState] = useState<DeviceDayState>({ status: 'loading' });
    const updates = useRef<ReturnType<typeof startDeviceDayUpdates> | null>(null);
    const retry = useCallback(() => updates.current?.refresh(), []);

    useFocusEffect(useCallback(() => {
        function updateAppState(appState: AppStateStatus): void {
            if (appState !== 'active') {
                updates.current?.stop();
                updates.current = null;

                return;
            }

            if (updates.current !== null) {
                updates.current.refresh();

                return;
            }

            updates.current = startDeviceDayUpdates(readDeviceTimeSnapshot, (update) => {
                if ('error' in update) {
                    const message = update.error instanceof LocalDataError && update.error.issue === 'time_zone'
                        ? 'Не удалось определить часовой пояс устройства.'
                        : 'Не удалось определить текущую дату устройства.';
                    setState((current) => current.status === 'error' && current.message === message
                        ? current
                        : { status: 'error', message, retry });

                    return;
                }

                const { today, timeZone } = update.day;
                setState((current) => current.status === 'ready' && current.today === today && current.timeZone === timeZone
                    ? current
                    : { status: 'ready', today, timeZone });
            });
        }

        const subscription = AppState.addEventListener('change', updateAppState);
        updateAppState(AppState.currentState);

        return () => {
            subscription.remove();
            updates.current?.stop();
            updates.current = null;
        };
    }, [retry]));

    return state;
}
