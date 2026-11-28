import { useNavigation } from 'expo-router';
import { useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PeriodPicker } from '@/components/PeriodPicker';
import { AppText } from '@/components/ui/AppText';
import { OutlineButton } from '@/components/ui/OutlineButton';
import {
    REPORT_DAYS_WITH_SEIZURES_LABEL,
    REPORT_EMPTY_MESSAGE,
    REPORT_TOTAL_ENTRIES_LABEL,
} from '@/features/report/docx-payload';
import { createReportSave } from '@/features/report/report-save';
import type { ReportSaveState } from '@/features/report/report-save';
import { readReport } from '@/features/report/report-snapshot';
import type { ReportSnapshot } from '@/features/report/report-snapshot';
import { useDeviceDay } from '@/hooks/useDeviceDay';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { readLocalRevision } from '@/state/local-revisions';
import { localRepositories } from '@/storage/local';
import { colors, spacing } from '@/theme/tokens';
import type { PeriodFilter } from '@/utils/period';

import { saveDocx } from '../../modules/report-docx';

export default function ReportScreen() {
    const navigation = useNavigation();
    const day = useDeviceDay();
    const today = day.status === 'ready' ? day.today : undefined;
    const timeZone = day.status === 'ready' ? day.timeZone : undefined;
    const dayKey = JSON.stringify([today, timeZone]);
    const [selection, setSelection] = useState<{ period: PeriodFilter; revision: number; dayKey: string }>({
        period: { kind: 'last7' },
        revision: 0,
        dayKey,
    });
    const { period, revision } = selection;

    // Returning to earlier inputs must start a fresh query before the screen can render results.
    if (selection.dayKey !== dayKey) {
        setSelection({ ...selection, dayKey, revision: revision + 1 });
    }

    const result = useLocalQuery(
        'seizures',
        JSON.stringify([period, today, timeZone, revision]),
        today !== undefined,
        async () => {
            const journalRevision = readLocalRevision('seizures');
            const snapshot = await readReport(localRepositories.seizures, period, today!);

            return { snapshot, journalRevision };
        },
    );
    const report = result.status === 'ready' && result.data.journalRevision === readLocalRevision('seizures')
        ? result.data
        : undefined;
    const snapshot = report?.snapshot;
    const visibleReport = useRef<{ snapshot: ReportSnapshot; journalRevision: number }>(undefined);
    const [saveState, setSaveState] = useState<ReportSaveState>({ status: 'idle' });
    const [save] = useState(() => createReportSave(saveDocx, setSaveState));
    const saving = saveState.status === 'saving';

    useLayoutEffect(() => {
        visibleReport.current = report;
    }, [report]);

    function changePeriod(nextPeriod: PeriodFilter): void {
        visibleReport.current = undefined;
        setSelection((current) => ({
            ...current,
            period: nextPeriod,
            revision: current.revision + 1,
        }));
    }

    function saveVisibleReport(): void {
        const report = visibleReport.current;

        if (navigation.isFocused() && report && report.journalRevision === readLocalRevision('seizures')) {
            void save(report.snapshot);
        }
    }

    return (
        <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
            <ScrollView contentContainerStyle={styles.content}>
                <AppText
                    variant="title"
                    accessibilityRole="header"
                    style={styles.title}
                >
                    Отчёт
                </AppText>
                <PeriodPicker value={period} onChange={changePeriod} today={today} />
                <View style={styles.block}>
                    {day.status === 'error' ? (
                        <>
                            <AppText color="danger">{day.message}</AppText>
                            <OutlineButton title="Повторить чтение даты" onPress={day.retry} />
                        </>
                    ) : result.status === 'error' ? (
                        <>
                            <AppText color="danger">Не удалось загрузить отчёт.</AppText>
                            <OutlineButton title="Повторить чтение отчёта" onPress={result.retry} />
                        </>
                    ) : snapshot === undefined ? (
                        <ActivityIndicator accessibilityLabel="Загрузка отчёта" color={colors.primary} />
                    ) : (
                        <>
                            <AppText variant="heading">{snapshot.periodLabel}</AppText>
                            <View style={styles.totals}>
                                <View style={styles.total}>
                                    <AppText variant="display">{snapshot.totalEntries}</AppText>
                                    <AppText variant="label" color="muted">{REPORT_TOTAL_ENTRIES_LABEL}</AppText>
                                </View>
                                <View style={styles.total}>
                                    <AppText variant="display">{snapshot.daysWithSeizures}</AppText>
                                    <AppText variant="label" color="muted">{REPORT_DAYS_WITH_SEIZURES_LABEL}</AppText>
                                </View>
                            </View>
                            {snapshot.totalEntries === 0 && (
                                <AppText color="muted">{REPORT_EMPTY_MESSAGE}</AppText>
                            )}
                        </>
                    )}
                    <OutlineButton
                        title="Сохранить DOCX"
                        disabled={snapshot === undefined}
                        loading={saving}
                        accessibilityState={{ busy: saving }}
                        onPress={saveVisibleReport}
                    />
                    {saveState.status === 'saved' && (
                        <AppText color="ok" accessibilityLiveRegion="polite">
                            Сохранён файл «{saveState.displayName}».
                        </AppText>
                    )}
                    {saveState.status === 'error' && (
                        <AppText color="danger" accessibilityLiveRegion="polite">
                            {saveState.message}
                        </AppText>
                    )}
                </View>
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    screen: { backgroundColor: colors.background, flex: 1 },
    content: { paddingBottom: spacing.xxxl },
    title: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
    block: { gap: spacing.md, paddingHorizontal: spacing.lg, paddingTop: spacing.md },
    totals: { flexDirection: 'row', gap: spacing.md },
    total: { flex: 1 },
});
