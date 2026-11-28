import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import type { LocalSeizure } from '@/domain/local-types';
import { colors, radius, spacing } from '@/theme/tokens';

export function SeizureRow({ seizure, onPress }: { seizure: LocalSeizure; onPress: () => void }) {
    const time = seizure.localTime.slice(0, 5);

    return (
        <Pressable
            accessibilityRole="button"
            accessibilityLabel={seizure.comment ? `${time}, ${seizure.comment}` : time}
            accessibilityHint="Открыть запись"
            onPress={onPress}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        >
            <AppText variant="heading">{time}</AppText>
            {seizure.comment && (
                <View style={styles.comment}>
                    <AppText color="muted" numberOfLines={2}>{seizure.comment}</AppText>
                </View>
            )}
        </Pressable>
    );
}

const styles = StyleSheet.create({
    row: {
        alignItems: 'center',
        flexDirection: 'row',
        backgroundColor: colors.surface,
        borderRadius: radius.control,
        gap: spacing.md,
        marginBottom: spacing.xs,
        minHeight: 48,
        padding: spacing.md,
    },
    pressed: { backgroundColor: colors.primarySoft },
    comment: { flex: 1 },
});
