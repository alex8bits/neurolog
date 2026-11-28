import { Tabs } from 'expo-router/js-tabs';
import { StyleSheet } from 'react-native';

import { JournalTabIcon, MedicationsTabIcon, ReportTabIcon } from '@/components/navigation/TabIcons';
import { colors, fontFamily, type } from '@/theme/tokens';

export default function TabsLayout() {
    return (
        <Tabs
            initialRouteName="index"
            screenOptions={{
                headerShown: false,
                tabBarActiveTintColor: colors.primary,
                tabBarInactiveTintColor: colors.muted,
                tabBarLabelStyle: {
                    fontFamily: fontFamily.bold,
                    fontSize: type.caption.fontSize,
                },
                tabBarStyle: styles.bar,
            }}
        >
            <Tabs.Screen
                name="index"
                options={{ title: 'Журнал', tabBarIcon: ({ color }) => <JournalTabIcon color={color} /> }}
            />
            <Tabs.Screen
                name="medications"
                options={{ title: 'Препараты', tabBarIcon: ({ color }) => <MedicationsTabIcon color={color} /> }}
            />
            <Tabs.Screen
                name="report"
                options={{ title: 'Отчёт', tabBarIcon: ({ color }) => <ReportTabIcon color={color} /> }}
            />
        </Tabs>
    );
}

const styles = StyleSheet.create({
    bar: {
        backgroundColor: colors.white,
        borderTopColor: colors.line,
        borderTopWidth: StyleSheet.hairlineWidth,
    },
});
