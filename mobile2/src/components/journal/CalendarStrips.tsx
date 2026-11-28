import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import type { CalendarDay } from '@/features/journal/journal-history';
import { colors, radius, spacing } from '@/theme/tokens';

const weekLabels = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const levels = [colors.strip0, colors.strip1, colors.strip2, colors.strip3];

export function CalendarStrips({ week, month }: { week: CalendarDay[]; month: CalendarDay[] }) {
    return (
        <View style={styles.card}>
            <AppText variant="heading">Неделя</AppText>
            <View style={styles.week}>
                {week.map((day, index) => (
                    <View
                        key={day.date}
                        accessible
                        accessibilityLabel={day.future ? `${day.date}, будущий день` : `${day.date}, приступов ${day.count}`}
                        style={[
                            styles.day,
                            { backgroundColor: day.future ? colors.background : levels[Math.min(day.count, 3)] },
                        ]}
                    >
                        <AppText variant="caption" color={day.count >= 3 ? 'white' : 'text'}>
                            {weekLabels[index]}
                        </AppText>
                        <AppText variant="label" color={day.count >= 3 ? 'white' : 'text'}>
                            {day.future ? '—' : day.count}
                        </AppText>
                    </View>
                ))}
            </View>
            <AppText variant="heading">Последние 30 дней</AppText>
            <View style={styles.month}>
                {month.map((day) => (
                    <View
                        key={day.date}
                        accessible
                        accessibilityLabel={`${day.date}, приступов ${day.count}`}
                        style={[styles.cell, { backgroundColor: levels[Math.min(day.count, 3)] }]}
                    />
                ))}
            </View>
            <View style={styles.ends}>
                <AppText variant="caption" color="muted">{month[0].date}</AppText>
                <AppText variant="caption" color="muted">{month[month.length - 1].date}</AppText>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    card: { backgroundColor: colors.surface, borderRadius: radius.sheet, padding: spacing.md, gap: spacing.sm },
    week: { flexDirection: 'row', gap: spacing.xs },
    day: { flex: 1, alignItems: 'center', borderRadius: radius.cell, paddingVertical: spacing.xs },
    month: { flexDirection: 'row', gap: 2 },
    cell: { flex: 1, height: 20, borderRadius: 2 },
    ends: { flexDirection: 'row', justifyContent: 'space-between' },
});
