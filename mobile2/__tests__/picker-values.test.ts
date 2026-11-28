import type { AndroidNativeProps } from '@react-native-community/datetimepicker';
import type * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CalendarInput } from '@/components/CalendarInput';
import { isCustomRangeValid } from '@/utils/period';
import { fromPickerDate, toPickerDate } from '@/utils/picker-values';

const openPicker = vi.hoisted(() => vi.fn<(props: AndroidNativeProps) => void>());
const setTyped = vi.hoisted(() => vi.fn());

vi.mock('@react-native-community/datetimepicker', () => ({ DateTimePickerAndroid: { open: openPicker } }));
vi.mock('react', async (importOriginal) => ({
    ...await importOriginal<typeof React>(),
    useState: (initial: unknown) => [initial, setTyped],
}));
vi.mock('react-native', () => ({
    Pressable: 'Pressable',
    Text: 'Text',
    StyleSheet: { create: (styles: unknown) => styles },
}));

beforeEach(() => {
    vi.stubEnv('TZ', 'Europe/Berlin');
    openPicker.mockClear();
    setTyped.mockClear();
});

afterEach(() => vi.unstubAllEnvs());

describe('calendar picker values', () => {
    it.each(['2024-02-29', '0001-01-01', '0099-02-28', '9999-12-31'])('round-trips %s in UTC', (value) => {
        const date = toPickerDate('date', value);
        expect(date.toISOString()).toBe(`${value}T00:00:00.000Z`);
        expect(fromPickerDate('date', date)).toBe(value);
    });

    it('keeps 02:30 as calendar fields on the Berlin spring transition date', () => {
        const date = toPickerDate('date', '2026-03-29');
        const minute = toPickerDate('time', '02:30');
        date.setUTCHours(minute.getUTCHours(), minute.getUTCMinutes());

        expect(date.getHours()).toBe(4);
        expect(fromPickerDate('time', date)).toBe('02:30');
        expect(fromPickerDate('time', minute)).toBe('02:30');
    });

    it('passes UTC to the native picker and commits only confirmation', () => {
        const onChange = vi.fn<(value: string) => void>();
        const input = CalendarInput({ mode: 'date', value: '2026-03-28', onChange, label: 'От' });
        input.props.children[0].props.onPress();

        const [props] = openPicker.mock.calls[0];
        expect(props.timeZoneName).toBe('UTC');
        expect(props.value.toISOString()).toBe('2026-03-28T00:00:00.000Z');

        if (props.onDismiss) {
            props.onDismiss();
        } else {
            props.onChange?.({ type: 'dismissed', nativeEvent: { timestamp: props.value.getTime(), utcOffset: 0 } });
        }

        expect(onChange).not.toHaveBeenCalled();

        const selected = toPickerDate('date', '2026-03-29');
        props.onValueChange?.({ nativeEvent: { timestamp: selected.getTime(), utcOffset: 0 } }, selected);
        expect(onChange).toHaveBeenCalledExactlyOnceWith('2026-03-29');
        expect(isCustomRangeValid(onChange.mock.calls[0][0], '2026-03-29')).toBe(true);
    });

    it('opens direct date entry for an early date without changing the value', () => {
        const onChange = vi.fn();
        const input = CalendarInput({ mode: 'date', value: '0099-02-28', onChange, label: 'От' });
        input.props.children[0].props.onPress();
        expect(openPicker).not.toHaveBeenCalled();
        expect(setTyped).toHaveBeenCalledExactlyOnceWith('0099-02-28');
        expect(onChange).not.toHaveBeenCalled();
    });
});
