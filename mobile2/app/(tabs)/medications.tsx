import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { MedicationCard } from '@/components/medications/MedicationCard';
import { emptyMedicationFilter, MedicationFilters } from '@/components/medications/MedicationFilters';
import { AppText } from '@/components/ui/AppText';
import { OutlineButton } from '@/components/ui/OutlineButton';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { useMedicationSearch } from '@/features/medications/useMedicationSearch';
import { useDeviceDay } from '@/hooks/useDeviceDay';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { localRepositories } from '@/storage/local';
import { colors, spacing } from '@/theme/tokens';

export default function MedicationsScreen() {
    const router = useRouter();
    const day = useDeviceDay();
    const [filters, setFilters] = useState(emptyMedicationFilter);
    const { name, status, from, to } = filters;
    const search = useMedicationSearch(name);
    const today = day.status === 'ready' ? day.today : undefined;
    const zone = day.status === 'ready' ? day.timeZone : undefined;
    const invalidRange = from !== null && to !== null && from > to;
    const query = useLocalQuery(
        'medications',
        JSON.stringify([today, zone, search, status, from, to]),
        today !== undefined && search !== null && !invalidRange,
        () => localRepositories.medications.list({
            today: today!,
            q: search || undefined,
            status: status === 'all' ? undefined : status,
            from: from ?? undefined,
            to: to ?? undefined,
        }),
    );

    const hasFilters = Boolean(search) || status !== 'all' || from !== null || to !== null;
    const data = !invalidRange && day.status === 'ready' && query.status === 'ready' ? query.data : [];
    let notice = null;

    if (!invalidRange) {
        if (day.status === 'error' || query.status === 'error') {
            const message = day.status === 'error' ? day.message : 'Не удалось загрузить препараты.';
            const retry = day.status === 'error' ? day.retry : query.retry;
            notice = (
                <View style={styles.notice}>
                    <AppText accessibilityRole="alert" color="danger" style={styles.center}>{message}</AppText>
                    <OutlineButton title="Повторить" onPress={retry} />
                </View>
            );
        } else if (day.status === 'loading' || query.status === 'loading') {
            notice = <ActivityIndicator accessibilityLabel="Загрузка препаратов" color={colors.primary} style={styles.notice} />;
        } else {
            notice = (
                <AppText color="muted" style={[styles.notice, styles.center]}>
                    {hasFilters ? 'По этим фильтрам ничего не найдено.' : 'Препаратов пока нет.'}
                </AppText>
            );
        }
    }

    return (
        <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
            <FlatList
                contentContainerStyle={styles.content}
                data={data}
                keyboardShouldPersistTaps="handled"
                keyExtractor={(item) => item.id}
                ListHeaderComponent={(
                    <View style={styles.header}>
                        <AppText variant="title" accessibilityRole="header">Препараты</AppText>
                        <PrimaryButton title="Добавить препарат" onPress={() => router.push('/(journal)/medication')} />
                        <MedicationFilters value={filters} onChange={setFilters} invalidRange={invalidRange} today={today} />
                    </View>
                )}
                ListEmptyComponent={notice}
                renderItem={({ item }) => (
                    <MedicationCard
                        medication={item}
                        onPress={() => router.push({ pathname: '/(journal)/medication', params: { id: item.id } })}
                    />
                )}
            />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    screen: { backgroundColor: colors.background, flex: 1 },
    content: {
        gap: spacing.sm,
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.sm,
        paddingBottom: spacing.xxl,
    },
    header: { gap: spacing.md, paddingBottom: spacing.sm },
    notice: { alignItems: 'center', gap: spacing.md, padding: spacing.xxl },
    center: { textAlign: 'center' },
});
