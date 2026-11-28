import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { OutlineButton } from '@/components/ui/OutlineButton';
import { spacing } from '@/theme/tokens';

export default function NotFoundScreen() {
    const router = useRouter();

    return (
        <SafeAreaView style={styles.screen}>
            <ScrollView contentContainerStyle={styles.content}>
                <AppText variant="title" accessibilityRole="header">
                    Экран не найден
                </AppText>
                <OutlineButton
                    title="Вернуться в журнал"
                    onPress={() => router.dismissTo('/')}
                />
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
