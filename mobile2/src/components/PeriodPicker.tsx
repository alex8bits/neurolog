import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { CalendarInput } from '@/components/CalendarInput';
import { AppText } from '@/components/ui/AppText';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { colors, radius, spacing } from '@/theme/tokens';
import { isCustomRangeValid } from '@/utils/period';
import type { PeriodFilter } from '@/utils/period';
import { formatYmd } from '@/utils/time';

type PresetKind = 'today' | 'last7' | 'last30' | 'all';

/** Пресеты фильтра периода; «Период…» — отдельная ссылка рядом.
 *  «Всё» — последним: весь журнал остаётся явным выбором. */
const PERIOD_OPTIONS: { value: PresetKind; label: string }[] = [
    { value: 'today', label: 'Сегодня' },
    { value: 'last7', label: '7 дней' },
    { value: 'last30', label: '30 дн.' },
    { value: 'all', label: 'Всё' },
];

type Props = {
    value: PeriodFilter;
    onChange: (next: PeriodFilter) => void;
    today?: string;
};

export function PeriodPicker({ value, onChange, today }: Props) {
    const [draft, setDraft] = useState<{ from: string; to: string } | null>(null);
    const [invalidRange, setInvalidRange] = useState(false);

    function toggleCustomPeriod(): void {
        setInvalidRange(false);

        if (draft !== null) {
            setDraft(null);
        } else if (value.kind === 'custom') {
            setDraft({ from: value.from, to: value.to });
        } else {
            const date = today ?? formatYmd(new Date());
            setDraft({ from: date, to: date });
        }
    }

    function selectPreset(kind: PresetKind): void {
        setInvalidRange(false);
        setDraft(null);
        onChange({ kind });
    }

    function updateDraft(bound: 'from' | 'to', date: string): void {
        setDraft((current) => current === null ? null : { ...current, [bound]: date });
        setInvalidRange(false);
    }

    function applyCustomPeriod({ from, to }: { from: string; to: string }): void {
        if (!isCustomRangeValid(from, to)) {
            setInvalidRange(true);

            return;
        }

        setInvalidRange(false);
        onChange({ kind: 'custom', from, to });
    }

    return (
        <View>
            <View style={styles.filters}>
                <SegmentedControl
                    options={PERIOD_OPTIONS}
                    value={value.kind === 'custom' ? null : value.kind}
                    onChange={selectPreset}
                />
                <Pressable
                    accessibilityRole="button"
                    accessibilityState={{
                        selected: value.kind === 'custom',
                        expanded: draft !== null,
                    }}
                    style={styles.periodLink}
                    onPress={toggleCustomPeriod}
                >
                    <AppText
                        variant="label"
                        color={value.kind === 'custom' ? 'text' : 'primary'}
                    >
                        {value.kind === 'custom'
                            ? `Период: ${value.from} — ${value.to}`
                            : 'Период…'}
                    </AppText>
                </Pressable>
            </View>

            {draft !== null ? (
                <View>
                    <View style={styles.customRow}>
                        <CalendarInput
                            mode="date"
                            label="От"
                            value={draft.from}
                            style={styles.customDate}
                            onChange={(date) => updateDraft('from', date)}
                        />
                        <CalendarInput
                            mode="date"
                            label="До"
                            value={draft.to}
                            style={styles.customDate}
                            onChange={(date) => updateDraft('to', date)}
                        />
                        <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Применить период"
                            style={styles.customApply}
                            onPress={() => applyCustomPeriod(draft)}
                        >
                            <AppText variant="label" color="white">
                                Применить
                            </AppText>
                        </Pressable>
                    </View>
                    {invalidRange ? (
                        <AppText
                            variant="label"
                            color="danger"
                            style={styles.error}
                        >
                            Начало периода больше конца.
                        </AppText>
                    ) : null}
                </View>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    filters: {
        gap: spacing.xs,
        paddingBottom: spacing.md,
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.md,
    },
    periodLink: {
        alignItems: 'flex-end',
        justifyContent: 'center',
        minHeight: 44,
    },
    customRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: spacing.sm,
        paddingBottom: spacing.sm,
        paddingHorizontal: spacing.lg,
    },
    customDate: {
        flexGrow: 1,
    },
    customApply: {
        alignItems: 'center',
        backgroundColor: colors.primary,
        borderRadius: radius.control,
        justifyContent: 'center',
        minHeight: 44,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.sm,
    },
    error: {
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.sm,
    },
});
