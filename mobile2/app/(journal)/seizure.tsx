import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CalendarInput } from '@/components/CalendarInput';
import { AppText } from '@/components/ui/AppText';
import { BaseButton } from '@/components/ui/BaseButton';
import { OutlineButton } from '@/components/ui/OutlineButton';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { captureMoment } from '@/domain/local-time';
import { LocalDataError } from '@/domain/local-types';
import type { LocalSeizure } from '@/domain/local-types';
import { COMMENT_LIMIT, createSeizureSaver, formatUtcOffset, seizureDraftFromMoment } from '@/features/journal/seizure-form';
import type { SeizureDraft } from '@/features/journal/seizure-form';
import { parseFormRouteId, returnFromForm } from '@/navigation/form-route';
import { readDeviceTimeSnapshot } from '@/platform/device-time';
import { notifyLocalChange } from '@/state/local-revisions';
import { localRepositories, newLocalId } from '@/storage/local';
import { colors, radius, spacing, type } from '@/theme/tokens';

type LoadState =
    | { status: 'loading' | 'not_found' | 'read_error' | 'time_error' }
    | { status: 'ready'; draft: SeizureDraft; original: LocalSeizure | null };

const missingMessage = 'Запись о приступе уже недоступна.';
const seizures = localRepositories.seizures;

export default function SeizureFormRoute() {
    const { id: rawId } = useLocalSearchParams<{ id?: string | string[] }>();
    const { id, invalid } = parseFormRouteId(rawId);
    const router = useRouter();
    const close = () => returnFromForm(router, '/');

    return (
        <SafeAreaView style={styles.screen}>
            <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                <AppText variant="title" accessibilityRole="header">
                    {id ? 'Редактировать приступ' : 'Добавить приступ'}
                </AppText>
                {invalid ? (
                    <FormMessage message="Некорректная ссылка на приступ." close={close} />
                ) : (
                    <SeizureFormLoader key={id ?? 'create'} id={id} close={close} />
                )}
            </ScrollView>
        </SafeAreaView>
    );
}

function FormMessage({ message, close, retry }: { message: string; close: () => void; retry?: () => void }) {
    return (
        <>
            <AppText color="danger" accessibilityLiveRegion="polite">{message}</AppText>
            {retry && <PrimaryButton title="Повторить" onPress={retry} />}
            <OutlineButton title="Назад" onPress={close} />
        </>
    );
}

function SeizureFormLoader({ id, close }: { id: string | null; close: () => void }) {
    const [state, setState] = useState<LoadState>({ status: 'loading' });
    const [request, setRequest] = useState(0);

    useEffect(() => {
        let active = true;

        async function load(): Promise<LoadState> {
            if (!id) {
                try {
                    const { nowMs, timeZone } = readDeviceTimeSnapshot();
                    const draft = seizureDraftFromMoment(captureMoment(nowMs, timeZone));

                    return { status: 'ready', draft, original: null };
                } catch {
                    return { status: 'time_error' };
                }
            }

            try {
                const original = await seizures.getById(id);

                return original
                    ? { status: 'ready', draft: seizureDraftFromMoment(original, original.comment), original }
                    : { status: 'not_found' };
            } catch {
                return { status: 'read_error' };
            }
        }

        void load().then((result) => {
            if (active) {
                setState(result);
            }
        });

        return () => {
            active = false;
        };
    }, [id, request]);

    function retry() {
        setState({ status: 'loading' });
        setRequest((previous) => previous + 1);
    }

    switch (state.status) {
        case 'ready':
            return <SeizureForm initialDraft={state.draft} original={state.original} close={close} />;
        case 'not_found':
            return <FormMessage message={missingMessage} close={close} />;
        case 'read_error':
            return <FormMessage message="Не удалось загрузить приступ." close={close} retry={retry} />;
        case 'time_error':
            return <FormMessage message="Не удалось определить время и часовой пояс устройства." close={close} retry={retry} />;
        case 'loading':
            return <ActivityIndicator color={colors.primary} accessibilityLabel="Загрузка" />;
    }
}

function mutationError(error: unknown, deleting: boolean): string {
    if (error instanceof LocalDataError && error.code === 'validation') {
        switch (error.issue) {
            case 'skipped_time':
                return 'Этого времени не было из-за перевода часов. Выберите другое время.';
            case 'future_moment':
                return 'Время приступа может быть максимум на 5 минут позже текущего.';
            case 'time_zone':
                return 'Не удалось определить время в часовом поясе записи.';
            case undefined:
                return `Сократите комментарий до ${COMMENT_LIMIT} символов.`;
            default:
                return 'Проверьте дату и время приступа.';
        }
    }

    return deleting ? 'Не удалось удалить приступ. Попробуйте ещё раз.' : 'Не удалось сохранить приступ. Попробуйте ещё раз.';
}

function SeizureForm({ initialDraft, original, close }: {
    initialDraft: SeizureDraft;
    original: LocalSeizure | null;
    close: () => void;
}) {
    const navigation = useNavigation();
    const [draft, setDraft] = useState(initialDraft);
    const [offsets, setOffsets] = useState<[number, number] | null>(null);
    const [error, setError] = useState('');
    const [missing, setMissing] = useState(false);
    const [busy, setBusy] = useState<'save' | 'delete' | null>(null);
    const [completed, setCompleted] = useState<'save' | 'delete' | null>(null);
    const [save] = useState(() => createSeizureSaver({ repository: seizures, now: Date.now, newId: newLocalId }));
    const inFlight = useRef<'confirm' | 'mutating' | null>(null);
    const mounted = useRef(false);

    useEffect(() => {
        mounted.current = true;

        return () => {
            mounted.current = false;
        };
    }, []);

    function changeField<K extends keyof SeizureDraft>(field: K, value: SeizureDraft[K]) {
        if (inFlight.current || draft[field] === value) {
            return;
        }

        const timeChanged = field === 'localDate' || field === 'localTime';
        setDraft({ ...draft, ...(timeChanged ? { utcOffsetSeconds: null } : {}), [field]: value });
        setError('');

        if (timeChanged) {
            setOffsets(null);
        }
    }

    async function submit(deleteId?: string) {
        if (inFlight.current) {
            return;
        }

        inFlight.current = 'mutating';
        setBusy(deleteId ? 'delete' : 'save');
        setError('');
        let committed = false;

        try {
            if (deleteId) {
                // Refresh the journal if the row was already removed before this request.
                await seizures.delete(deleteId);
            } else {
                const result = await save(draft, original);

                if (result.status === 'choose_offset') {
                    setOffsets(result.offsets);

                    return;
                }
            }

            committed = true;
        } catch (cause) {
            if (cause instanceof LocalDataError && cause.code === 'not_found') {
                setMissing(true);
            } else {
                setError(mutationError(cause, Boolean(deleteId)));
            }
        } finally {
            if (!committed) {
                inFlight.current = null;
                setBusy(null);
            }
        }

        if (committed) {
            notifyLocalChange('seizures');

            if (mounted.current && navigation.isFocused()) {
                close();
            } else if (mounted.current) {
                setCompleted(deleteId ? 'delete' : 'save');
            }
        }
    }

    function confirmDelete() {
        if (!original || inFlight.current) {
            return;
        }

        inFlight.current = 'confirm';
        const release = () => {
            if (inFlight.current === 'confirm') {
                inFlight.current = null;
            }
        };
        Alert.alert('Удалить приступ?', 'Запись будет удалена из журнала.', [
            { text: 'Отмена', style: 'cancel', onPress: release },
            {
                text: 'Удалить',
                style: 'destructive',
                onPress: () => {
                    release();
                    void submit(original.id);
                },
            },
        ], { cancelable: true, onDismiss: release });
    }

    if (completed) {
        return (
            <>
                <AppText color="ok">{completed === 'delete' ? 'Приступ удалён.' : 'Приступ сохранён.'}</AppText>
                <OutlineButton title="Назад" onPress={close} />
            </>
        );
    }

    if (missing) {
        return <FormMessage message={missingMessage} close={close} />;
    }

    const disabled = busy !== null;

    return (
        <>
            <View style={styles.fields}>
                <View style={styles.dateAndTime}>
                    <CalendarInput
                        mode="date"
                        label="Дата"
                        value={draft.localDate}
                        disabled={disabled}
                        style={styles.dateField}
                        onChange={(value) => changeField('localDate', value)}
                    />
                    <CalendarInput
                        mode="time"
                        label="Время"
                        value={draft.localTime}
                        disabled={disabled}
                        onChange={(value) => changeField('localTime', value)}
                    />
                </View>
                <AppText variant="label" color="muted">Часовой пояс {draft.timeZone}</AppText>
                {offsets && (
                    <View style={styles.field}>
                        <AppText variant="label">Это время было дважды. Выберите смещение.</AppText>
                        <SegmentedControl
                            value={draft.utcOffsetSeconds?.toString() ?? null}
                            options={offsets.map((offset) => ({ value: String(offset), label: formatUtcOffset(offset) }))}
                            onChange={(value) => changeField('utcOffsetSeconds', Number(value))}
                        />
                    </View>
                )}
                <View style={styles.field}>
                    <AppText variant="label">Комментарий</AppText>
                    <TextInput
                        accessibilityLabel="Комментарий"
                        placeholder="Необязательно"
                        placeholderTextColor={colors.muted}
                        style={styles.input}
                        editable={!disabled}
                        multiline
                        value={draft.comment}
                        onChangeText={(value) => changeField('comment', value)}
                    />
                </View>
            </View>
            {!!error && <AppText color="danger" accessibilityLiveRegion="polite">{error}</AppText>}
            <PrimaryButton
                title="Сохранить"
                loading={busy === 'save'}
                disabled={disabled || (offsets !== null && draft.utcOffsetSeconds === null)}
                onPress={() => void submit()}
            />
            <OutlineButton title="Отмена" disabled={disabled} onPress={close} />
            {original && (
                <BaseButton
                    title="Удалить приступ"
                    background="transparent"
                    border={colors.danger}
                    textColor={colors.danger}
                    loading={busy === 'delete'}
                    disabled={disabled}
                    onPress={confirmDelete}
                />
            )}
        </>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1 },
    content: { gap: spacing.md, padding: spacing.xxl },
    fields: { gap: spacing.md, marginVertical: spacing.sm },
    field: { gap: spacing.xs },
    dateAndTime: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    dateField: { flexGrow: 1 },
    input: {
        ...type.body,
        backgroundColor: colors.surface,
        borderColor: colors.line,
        borderRadius: radius.control,
        borderWidth: 1,
        color: colors.text,
        minHeight: 96,
        padding: spacing.md,
        textAlignVertical: 'top',
    },
});
