import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { OutlineButton } from '@/components/ui/OutlineButton';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { useSupport } from '@/features/support/useSupport';
import { colors, radius, spacing } from '@/theme/tokens';

export default function AboutScreen() {
    const router = useRouter();
    const { view, start, reconcile, dismiss } = useSupport();
    const version = Constants.expoConfig?.version;

    return (
        <SafeAreaView edges={['top', 'left', 'right', 'bottom']} style={styles.screen}>
            <ScrollView contentContainerStyle={styles.content}>
                <AppText variant="title" accessibilityRole="header">О приложении</AppText>
                <View style={styles.block}>
                    <AppText variant="label">
                        {version ? `НейроЛог, версия ${version}` : 'НейроЛог'}
                    </AppText>
                    <AppText color="muted">
                        Дневник приступов. Отмечайте приступ одним нажатием или добавляйте его позже с точным временем, ведите список препаратов и сохраняйте отчёт за выбранный период в DOCX, чтобы показать врачу.
                    </AppText>
                </View>
                <View style={styles.block}>
                    <AppText variant="label" accessibilityRole="header">Поддержка проекта</AppText>
                    <AppText color="muted">
                        Добровольная разовая поддержка разработки. Покупка ничего не открывает: все функции приложения доступны без оплаты. Поддержать можно любое количество раз.
                    </AppText>
                    {view.message !== null && (
                        <AppText accessibilityLiveRegion="polite" color={view.tone}>
                            {view.message}
                        </AppText>
                    )}
                    {view.pending ? (
                        <>
                            <PrimaryButton
                                title="Проверить платёж"
                                loading={view.busy}
                                disabled={!view.canReconcile}
                                onPress={reconcile}
                            />
                            {(view.canDismiss || (view.busy && view.checked)) && (
                                <OutlineButton title="Забыть платёж" disabled={!view.canDismiss} onPress={dismiss} />
                            )}
                        </>
                    ) : (
                        <PrimaryButton
                            title="Поддержать проект"
                            loading={view.busy}
                            disabled={!view.canStart}
                            onPress={start}
                        />
                    )}
                </View>
                <OutlineButton title="К журналу" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    screen: { backgroundColor: colors.background, flex: 1 },
    content: { padding: spacing.lg, gap: spacing.lg },
    block: {
        gap: spacing.sm,
        padding: spacing.lg,
        borderRadius: radius.sheet,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.line,
    },
});
