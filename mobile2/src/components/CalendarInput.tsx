import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, TextInput, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { OutlineButton } from '@/components/ui/OutlineButton';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { isYmd } from '@/domain/local-time';
import { colors, radius, spacing } from '@/theme/tokens';
import { fromPickerDate, toPickerDate } from '@/utils/picker-values';
import type { CalendarInputMode } from '@/utils/picker-values';
import { formatYmd } from '@/utils/time';

interface Props {
    mode: CalendarInputMode;
    label: string;
    value: string | null;
    onChange: (value: string) => void;
    fallbackValue?: string;
    placeholder?: string;
    disabled?: boolean;
    style?: StyleProp<ViewStyle>;
}

// Android's classic calendar switches to Julian days before the Gregorian reform.
const firstNativeDate = '1583-01-01';
const dateBounds = {
    minimumDate: toPickerDate('date', firstNativeDate),
    maximumDate: toPickerDate('date', '9999-12-31'),
};

export function CalendarInput({
    mode, label, value, onChange, fallbackValue, placeholder, disabled, style,
}: Props) {
    const [typed, setTyped] = useState<string | null>(null);

    function openPicker() {
        const initialValue = value ?? fallbackValue ?? (mode === 'date' ? formatYmd(new Date()) : '00:00');

        if (mode === 'date' && initialValue < firstNativeDate) {
            setTyped(initialValue);

            return;
        }

        DateTimePickerAndroid.open({
            mode,
            value: toPickerDate(mode, initialValue),
            timeZoneName: 'UTC',
            ...(mode === 'date' ? {
                ...dateBounds,
                neutralButton: { label: 'Ввести дату' },
                onNeutralButtonPress: () => setTyped(initialValue),
            } : { is24Hour: true }),
            onValueChange: (_event, date) => onChange(fromPickerDate(mode, date)),
        });
    }

    const shown = value ?? placeholder;
    const title = shown === undefined ? label : `${label}: ${shown}`;
    const closeTextEntry = () => setTyped(null);

    function applyTextEntry() {
        if (isYmd(typed)) {
            onChange(typed);
            closeTextEntry();
        }
    }

    return (
        <>
            <Pressable
                accessibilityRole="button"
                accessibilityLabel={title}
                accessibilityState={{ disabled }}
                disabled={disabled}
                style={({ pressed }) => [styles.control, (disabled || pressed) && styles.dimmed, style]}
                onPress={openPicker}
            >
                <AppText variant="label">{title}</AppText>
            </Pressable>
            {typed !== null && (
                <Modal animationType="fade" onRequestClose={closeTextEntry} transparent>
                    <View style={styles.overlay}>
                        <View style={styles.dialog}>
                            <AppText variant="heading">{label}</AppText>
                            <AppText color="muted" variant="label">Дата в формате ГГГГ-ММ-ДД</AppText>
                            <TextInput
                                accessibilityLabel="Дата в формате ГГГГ-ММ-ДД"
                                maxLength={10}
                                selectTextOnFocus
                                style={styles.input}
                                value={typed}
                                onChangeText={setTyped}
                            />
                            <PrimaryButton title="Применить дату" disabled={!isYmd(typed)} onPress={applyTextEntry} />
                            <OutlineButton title="Отмена" onPress={closeTextEntry} />
                        </View>
                    </View>
                </Modal>
            )}
        </>
    );
}

const styles = StyleSheet.create({
    control: {
        alignItems: 'center',
        backgroundColor: colors.surface,
        borderColor: colors.line,
        borderRadius: radius.control,
        borderWidth: 1,
        justifyContent: 'center',
        minHeight: 44,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
    },
    dimmed: { opacity: 0.6 },
    overlay: {
        backgroundColor: colors.overlay,
        flex: 1,
        justifyContent: 'center',
        padding: spacing.xxl,
    },
    dialog: {
        backgroundColor: colors.surface,
        borderRadius: radius.modal,
        gap: spacing.sm,
        padding: spacing.lg,
    },
    input: {
        borderColor: colors.line,
        borderRadius: radius.control,
        borderWidth: 1,
        color: colors.text,
        minHeight: 44,
        paddingHorizontal: spacing.md,
    },
});
