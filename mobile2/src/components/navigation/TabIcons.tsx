import { StyleSheet, View } from 'react-native';
import type { ColorValue } from 'react-native';

/**
 * Иконки нижних вкладок, нарисованные View — без SVG-зависимости.
 * Каждая занимает 24×24 и красится цветом вкладки (активной или нет).
 */

interface TabIconProps {
    color: ColorValue;
}

/** Журнал: лист календаря с шапкой, кольцами и отмеченным днём. */
export function JournalTabIcon({ color }: TabIconProps) {
    return (
        <View style={styles.box}>
            <View style={[styles.calendar, { borderColor: color }]}>
                <View style={[styles.calendarHeader, { backgroundColor: color }]} />
                <View style={[styles.calendarDay, { backgroundColor: color }]} />
            </View>
            <View style={[styles.ring, styles.ringLeft, { backgroundColor: color }]} />
            <View style={[styles.ring, styles.ringRight, { backgroundColor: color }]} />
        </View>
    );
}

/** Препараты: капсула под наклоном, одна половина закрашена. */
export function MedicationsTabIcon({ color }: TabIconProps) {
    return (
        <View style={styles.box}>
            <View style={[styles.capsule, { borderColor: color }]}>
                <View style={[styles.capsuleHalf, { backgroundColor: color }]} />
            </View>
        </View>
    );
}

/** Отчёт: лист документа со строками текста. */
export function ReportTabIcon({ color }: TabIconProps) {
    return (
        <View style={styles.box}>
            <View style={[styles.document, { borderColor: color }]}>
                <View style={[styles.line, { backgroundColor: color }]} />
                <View style={[styles.line, { backgroundColor: color }]} />
                <View style={[styles.line, styles.lineShort, { backgroundColor: color }]} />
            </View>
        </View>
    );
}

const STROKE = 2;

const styles = StyleSheet.create({
    box: { alignItems: 'center', height: 24, justifyContent: 'center', width: 24 },

    calendar: {
        borderRadius: 4,
        borderWidth: STROKE,
        height: 19,
        marginTop: 3,
        overflow: 'hidden',
        width: 20,
    },
    calendarHeader: { height: 5 },
    calendarDay: { borderRadius: 1.5, height: 5, marginLeft: 9, marginTop: 3, width: 5 },
    ring: { borderRadius: 1, height: 5, position: 'absolute', top: 1, width: STROKE },
    ringLeft: { left: 7 },
    ringRight: { right: 7 },

    capsule: {
        borderRadius: 5,
        borderWidth: STROKE,
        flexDirection: 'row',
        height: 10,
        overflow: 'hidden',
        transform: [{ rotate: '-45deg' }],
        width: 24,
    },
    capsuleHalf: { width: 10 },

    document: {
        borderRadius: 3,
        borderWidth: STROKE,
        gap: 2.5,
        height: 22,
        paddingHorizontal: 3,
        paddingTop: 4,
        width: 17,
    },
    line: { borderRadius: 1, height: STROKE, width: '100%' },
    lineShort: { width: '60%' },
});
