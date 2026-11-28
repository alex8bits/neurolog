import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { QuickRecordButton } from '@/components/journal/QuickRecordButton';
import { AppText } from '@/components/ui/AppText';
import { OutlineButton } from '@/components/ui/OutlineButton';
import { returnFromForm } from '@/navigation/form-route';
import { spacing } from '@/theme/tokens';

export default function QuickEntryScreen() {
    const router = useRouter();

    return (
        <SafeAreaView style={styles.screen}>
            <ScrollView contentContainerStyle={styles.content}>
                <AppText variant="title" accessibilityRole="header">
                    Быстрая запись
                </AppText>
                <QuickRecordButton />
                <OutlineButton title="Назад" onPress={() => returnFromForm(router, '/')} />
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1 },
    content: {
        alignItems: 'center',
        flexGrow: 1,
        gap: spacing.md,
        justifyContent: 'center',
        padding: spacing.xxl,
    },
});
