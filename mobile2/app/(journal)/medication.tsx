import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { MedicationEditor } from '@/components/medications/MedicationEditor';
import { AppText } from '@/components/ui/AppText';
import { OutlineButton } from '@/components/ui/OutlineButton';
import { localDateAt } from '@/domain/local-time';
import type { LocalMedication, MedicationFields } from '@/domain/local-types';
import { parseFormRouteId, returnFromForm } from '@/navigation/form-route';
import { readDeviceTimeSnapshot } from '@/platform/device-time';
import { notifyLocalChange } from '@/state/local-revisions';
import { localRepositories } from '@/storage/local';
import { colors, spacing } from '@/theme/tokens';

type FormLoad =
    | { status: 'loading' }
    | { status: 'error'; message: string }
    | { status: 'ready'; initial: MedicationFields }
    | { status: 'missing' };

function openNewForm(): FormLoad {
    try {
        const { nowMs, timeZone } = readDeviceTimeSnapshot();

        return {
            status: 'ready',
            initial: {
                name: '', dosage: '', unit: 'pil', startDate: localDateAt(nowMs, timeZone),
                endDate: null, intakeDays: 1, breakDays: 0,
            },
        };
    } catch {
        return { status: 'error', message: 'Не удалось определить текущую дату устройства.' };
    }
}

function MedicationForm({ id, onCancel, onCommit }: { id: string | null; onCancel: () => void; onCommit: () => void }) {
    const [load, setLoad] = useState<FormLoad>(() => id === null ? openNewForm() : { status: 'loading' });
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        if (id === null) {
            return;
        }

        let current = true;

        function publish(result: FormLoad) {
            if (current) {
                setLoad(result);
            }
        }

        void localRepositories.medications.getById(id).then(
            (medication: LocalMedication | null) => publish(medication === null
                ? { status: 'missing' }
                : { status: 'ready', initial: medication }),
            () => publish({ status: 'error', message: 'Не удалось загрузить запись о приёме.' }),
        );

        return () => {
            current = false;
        };
    }, [id, attempt]);

    function retry() {
        if (id === null) {
            setLoad(openNewForm());

            return;
        }

        setLoad({ status: 'loading' });
        setAttempt((previous) => previous + 1);
    }

    if (load.status === 'ready') {
        return <MedicationEditor id={id} initial={load.initial} onCancel={onCancel} onCommit={onCommit} />;
    }

    return (
        <View style={styles.notice}>
            {load.status === 'loading' && <ActivityIndicator accessibilityLabel="Загрузка препарата" color={colors.primary} />}
            {load.status === 'error' && (
                <>
                    <AppText accessibilityRole="alert" color="danger">{load.message}</AppText>
                    <OutlineButton title="Повторить" onPress={retry} />
                </>
            )}
            {load.status === 'missing' && <AppText accessibilityRole="alert">Запись о приёме уже недоступна.</AppText>}
            <OutlineButton title="Назад" onPress={onCancel} />
        </View>
    );
}

export default function MedicationFormRoute() {
    const { id: rawId } = useLocalSearchParams<{ id?: string | string[] }>();
    const { id, invalid } = parseFormRouteId(rawId);
    const navigation = useNavigation();
    const router = useRouter();
    const close = () => returnFromForm(router, '/medications');

    function commit() {
        notifyLocalChange('medications');

        if (navigation.isFocused()) {
            close();
        }
    }

    return (
        <SafeAreaView style={styles.screen}>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
                <AppText variant="title" accessibilityRole="header">
                    {id === null ? 'Добавить препарат' : 'Изменить препарат'}
                </AppText>
                {invalid ? (
                    <View style={styles.notice}>
                        <AppText accessibilityRole="alert" color="danger">Некорректная ссылка на препарат.</AppText>
                        <OutlineButton title="Назад" onPress={close} />
                    </View>
                ) : (
                    <MedicationForm key={id ?? 'new'} id={id} onCancel={close} onCommit={commit} />
                )}
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    content: { gap: spacing.lg, paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xxl },
    notice: { gap: spacing.md },
});
