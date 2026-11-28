import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import type { ListedMedication, MedicationStatus } from '@/domain/local-types';
import { formatDosage, MEDICATION_UNIT_OPTIONS } from '@/features/medications/medication-labels';
import { colors, radius, spacing } from '@/theme/tokens';

const statusLabels = {
    planned: 'Запланирован',
    active: 'Активен',
    finished: 'Завершён',
} satisfies Record<MedicationStatus, string>;

export function MedicationCard({ medication, onPress }: { medication: ListedMedication; onPress: () => void }) {
    const { name, dosage, unit, status, startDate, endDate, intakeDays, breakDays } = medication;
    const unitLabel = MEDICATION_UNIT_OPTIONS.find((option) => option.value === unit)?.label;
    const cycleLabel = breakDays === 0 ? 'Каждый день' : `Приём ${intakeDays} дн. / перерыв ${breakDays} дн.`;

    return (
        <Pressable
            accessibilityRole="button"
            accessibilityHint="Открывает запись о приёме"
            onPress={onPress}
            style={({ pressed }) => [styles.card, pressed && styles.pressed]}
        >
            <View style={styles.header}>
                <AppText variant="heading" style={styles.name}>{name}</AppText>
                <AppText variant="caption" style={[styles.badge, styles[status]]}>
                    {statusLabels[status]}
                </AppText>
            </View>
            <AppText>{formatDosage(dosage)} {unitLabel}</AppText>
            <AppText variant="label" color="muted">С {startDate}{endDate ? ` по ${endDate}` : ''}</AppText>
            <AppText variant="label" color="muted">{cycleLabel}</AppText>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    card: {
        backgroundColor: colors.surface,
        borderColor: colors.line,
        borderRadius: radius.sheet,
        borderWidth: 1,
        gap: spacing.xs,
        padding: spacing.md,
    },
    header: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
    name: { flex: 1 },
    badge: {
        borderRadius: radius.control,
        overflow: 'hidden',
        paddingHorizontal: spacing.sm,
        paddingVertical: spacing.xs,
    },
    planned: { backgroundColor: colors.sunSoft },
    active: { backgroundColor: colors.primarySoft, color: colors.primary },
    finished: { backgroundColor: colors.background, color: colors.muted },
    pressed: { opacity: 0.75 },
});
