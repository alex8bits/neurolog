import { StyleSheet, TextInput, View } from 'react-native';

import { CalendarInput } from '@/components/CalendarInput';
import { AppText } from '@/components/ui/AppText';
import { OutlineButton } from '@/components/ui/OutlineButton';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import type { MedicationStatus } from '@/domain/local-types';
import { colors, radius, spacing, type } from '@/theme/tokens';

const statusOptions = [
    { value: 'all', label: 'Все' },
    { value: 'planned', label: 'План' },
    { value: 'active', label: 'Идёт' },
    { value: 'finished', label: 'Окончен' },
] as const;

export interface MedicationFilterDraft {
    name: string;
    status: 'all' | MedicationStatus;
    from: string | null;
    to: string | null;
}

export const emptyMedicationFilter: MedicationFilterDraft = { name: '', status: 'all', from: null, to: null };

interface Props {
    value: MedicationFilterDraft;
    onChange: (value: MedicationFilterDraft) => void;
    invalidRange: boolean;
    today?: string;
}

export function MedicationFilters({ value, onChange, invalidRange, today }: Props) {
    const { name, status, from, to } = value;
    const filtersActive = name !== '' || status !== 'all' || from !== null || to !== null;

    return (
        <View style={styles.filters}>
            <TextInput
                accessibilityLabel="Поиск по названию"
                autoCapitalize="none"
                onChangeText={(next) => onChange({ ...value, name: next })}
                placeholder="Поиск по названию"
                placeholderTextColor={colors.muted}
                returnKeyType="search"
                style={styles.search}
                value={name}
            />
            <SegmentedControl
                options={statusOptions}
                value={status}
                onChange={(next) => onChange({ ...value, status: next })}
            />
            <View style={styles.dates}>
                <CalendarInput
                    fallbackValue={today}
                    label="Период с"
                    mode="date"
                    value={from}
                    onChange={(next) => onChange({ ...value, from: next })}
                    style={styles.date}
                />
                <CalendarInput
                    fallbackValue={today}
                    label="Период по"
                    mode="date"
                    value={to}
                    onChange={(next) => onChange({ ...value, to: next })}
                    style={styles.date}
                />
            </View>
            {invalidRange && (
                <AppText accessibilityRole="alert" variant="label" color="danger">
                    Конец периода не может быть раньше начала.
                </AppText>
            )}
            {filtersActive && <OutlineButton title="Сбросить фильтры" onPress={() => onChange(emptyMedicationFilter)} />}
        </View>
    );
}

const styles = StyleSheet.create({
    filters: { gap: spacing.sm },
    search: {
        ...type.body,
        color: colors.text,
        backgroundColor: colors.surface,
        borderColor: colors.line,
        borderRadius: radius.control,
        borderWidth: 1,
        minHeight: 44,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
    },
    dates: { flexDirection: 'row', gap: spacing.sm },
    date: { flex: 1 },
});
