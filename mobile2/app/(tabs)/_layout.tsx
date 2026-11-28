import { Tabs } from 'expo-router/js-tabs';
import { StyleSheet, View } from 'react-native';

import { colors, fontFamily, radius, type } from '@/theme/tokens';

export default function TabsLayout() {
    return (
        <Tabs
            initialRouteName="index"
            screenOptions={{
                headerShown: false,
                tabBarActiveTintColor: colors.primary,
                tabBarInactiveTintColor: colors.muted,
                tabBarIcon: ({ color }) => (
                    <View style={[styles.icon, { backgroundColor: color }]} />
                ),
                tabBarLabelStyle: {
                    fontFamily: fontFamily.bold,
                    fontSize: type.caption.fontSize,
                },
                tabBarStyle: styles.bar,
            }}
        >
            <Tabs.Screen name="index" options={{ title: 'Журнал' }} />
            <Tabs.Screen name="medications" options={{ title: 'Препараты' }} />
            <Tabs.Screen name="report" options={{ title: 'Отчёт' }} />
        </Tabs>
    );
}

const styles = StyleSheet.create({
    bar: {
        backgroundColor: colors.white,
        borderTopColor: colors.line,
        borderTopWidth: StyleSheet.hairlineWidth,
    },
    icon: { borderRadius: radius.cell, height: 20, width: 20 },
});
