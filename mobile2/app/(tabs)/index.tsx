import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, SectionList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CalendarStrips } from '@/components/journal/CalendarStrips';
import { QuickRecordButton } from '@/components/journal/QuickRecordButton';
import { SeizureRow } from '@/components/journal/SeizureRow';
import { PeriodPicker } from '@/components/PeriodPicker';
import { AppText } from '@/components/ui/AppText';
import { OutlineButton } from '@/components/ui/OutlineButton';
import { readJournal } from '@/features/journal/journal-history';
import { useDeviceDay } from '@/hooks/useDeviceDay';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { localRepositories } from '@/storage/local';
import { colors, spacing } from '@/theme/tokens';
import type { PeriodFilter } from '@/utils/period';

export default function JournalScreen() {
    const router = useRouter();
    const [period, setPeriod] = useState<PeriodFilter>({ kind: 'last7' });
    const day = useDeviceDay();
    const today = day.status === 'ready' ? day.today : undefined;
    const result = useLocalQuery('seizures', JSON.stringify([period, day.status === 'ready' ? day.timeZone : null, today]),
        today !== undefined,
        () => readJournal(localRepositories.seizures, period, today!),
    );

    return (
        <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
            <SectionList
                sections={result.status === 'ready' ? result.data.groups : []}
                keyExtractor={(item) => item.id}
                stickySectionHeadersEnabled={false}
                contentContainerStyle={styles.content}
                ListHeaderComponent={(
                    <View style={styles.header}>
                        <View style={styles.titleRow}>
                            <AppText variant="title" accessibilityRole="header">Журнал</AppText>
                            <OutlineButton title="О приложении" onPress={() => router.push('/about')} />
                        </View>
                        <QuickRecordButton />
                        <OutlineButton title="Другое время" onPress={() => router.push('/(journal)/seizure')} />
                        <PeriodPicker value={period} onChange={setPeriod} today={today} />
                        {result.status === 'ready' && <CalendarStrips {...result.data.calendar} />}
                    </View>
                )}
                ListEmptyComponent={(
                    <View style={styles.empty}>
                        {day.status === 'error' ? (
                            <>
                                <AppText color="danger">{day.message}</AppText>
                                <OutlineButton title="Повторить чтение даты" onPress={day.retry} />
                            </>
                        ) : result.status === 'error' ? (
                            <>
                                <AppText color="danger">Не удалось загрузить журнал.</AppText>
                                <OutlineButton title="Повторить чтение журнала" onPress={result.retry} />
                            </>
                        ) : result.status === 'loading' ? (
                            <ActivityIndicator accessibilityLabel="Загрузка журнала" color={colors.primary} />
                        ) : (
                            <AppText color="muted">За выбранный период записей нет.</AppText>
                        )}
                    </View>
                )}
                renderSectionHeader={({ section }) => (
                    <AppText variant="label" color="muted" accessibilityRole="header" style={styles.date}>
                        {section.title}
                    </AppText>
                )}
                renderItem={({ item }) => (
                    <SeizureRow seizure={item} onPress={() => router.push({
                        pathname: '/(journal)/seizure',
                        params: { id: item.id },
                    })} />
                )}
            />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    screen: { backgroundColor: colors.background, flex: 1 },
    content: {
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.sm,
        paddingBottom: spacing.xxl,
    },
    empty: {
        alignItems: 'center',
        gap: spacing.sm,
        paddingVertical: spacing.xxl,
    },
    header: { gap: spacing.sm },
    titleRow: {
        alignItems: 'center',
        flexDirection: 'row',
        justifyContent: 'space-between',
        gap: spacing.sm,
    },
    date: { marginVertical: spacing.sm },
});
