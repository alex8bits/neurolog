import { StyleSheet, TextInput, View } from 'react-native';
import type { TextInputProps } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing, type } from '@/theme/tokens';

type Props = Pick<TextInputProps, 'value' | 'onChangeText' | 'editable' | 'inputMode' | 'autoCapitalize'> & {
    label: string;
    error?: string;
};

export function MedicationField({ label, error, ...input }: Props) {
    return (
        <View style={styles.field}>
            <AppText variant="label">{label}</AppText>
            <TextInput
                {...input}
                accessibilityLabel={label}
                style={[styles.input, error && styles.invalid]}
            />
            {error && <AppText variant="label" color="danger" accessibilityRole="alert">{error}</AppText>}
        </View>
    );
}

const styles = StyleSheet.create({
    field: { gap: spacing.xs },
    input: {
        ...type.body,
        backgroundColor: colors.surface,
        borderColor: colors.line,
        borderRadius: radius.control,
        borderWidth: 1,
        color: colors.text,
        minHeight: 44,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
    },
    invalid: { borderColor: colors.danger },
});
