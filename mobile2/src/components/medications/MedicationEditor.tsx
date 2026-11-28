import { useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { CalendarInput } from '@/components/CalendarInput';
import { AppText } from '@/components/ui/AppText';
import { BaseButton } from '@/components/ui/BaseButton';
import { OutlineButton } from '@/components/ui/OutlineButton';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { LocalDataError } from '@/domain/local-types';
import type { CreateMedicationInput, MedicationFields } from '@/domain/local-types';
import { validateMedicationFields } from '@/domain/medication-validation';
import { formatDosage, MEDICATION_UNIT_OPTIONS } from '@/features/medications/medication-labels';
import { useMedicationSearch } from '@/features/medications/useMedicationSearch';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { localRepositories, newLocalId } from '@/storage/local';
import { colors, radius, spacing } from '@/theme/tokens';
import { MedicationField } from './MedicationField';

const cycleOptions = [
    { value: 'daily', label: 'Каждый день' },
    { value: 'cycle', label: 'Циклом' },
] as const;

const fieldErrors: Record<keyof MedicationFields, string> = {
    name: 'Введите название длиной до 255 символов.',
    dosage: 'Введите дозу больше нуля и меньше миллиона, до 5 знаков после запятой.',
    unit: 'Выберите единицу.',
    startDate: 'Выберите допустимую дату начала.',
    endDate: 'Окончание приёма должно быть не раньше начала.',
    intakeDays: 'Введите целое число дней от 1 до 365.',
    breakDays: 'Введите целое число дней от 1 до 365.',
};

type Draft = Omit<MedicationFields, 'intakeDays' | 'breakDays'> & {
    cycle: 'daily' | 'cycle';
    intakeDays: string;
    breakDays: string;
};

type Operation = 'save' | 'delete';

interface Props {
    id: string | null;
    initial: MedicationFields;
    onCancel: () => void;
    onCommit: () => void;
}

function parseCycleDays(input: string): number {
    const value = input.trim();

    return /^0*[1-9]\d*$/.test(value) ? Number(value) : Number.NaN;
}

export function MedicationEditor({ id, initial, onCancel, onCommit }: Props) {
    const [draft, setDraft] = useState<Draft>(() => ({
        ...initial,
        dosage: formatDosage(initial.dosage),
        cycle: initial.breakDays === 0 ? 'daily' : 'cycle',
        intakeDays: String(initial.intakeDays),
        breakDays: String(initial.breakDays || 2),
    }));
    const [searchName, setSearchName] = useState('');
    const [invalidField, setInvalidField] = useState<keyof MedicationFields | null>(null);
    const [operation, setOperation] = useState<Operation | null>(null);
    const [failedOperation, setFailedOperation] = useState<Operation | null>(null);
    const [completed, setCompleted] = useState<Operation | null>(null);
    const [missing, setMissing] = useState(false);
    const inFlight = useRef<'confirm' | 'mutating' | null>(null);
    const previousCreate = useRef<{ key: string; input: CreateMedicationInput } | null>(null);
    const busy = operation !== null;
    const search = useMedicationSearch(searchName);
    const suggestions = useLocalQuery(
        'medications',
        search ?? '',
        Boolean(search) && !busy && !missing,
        () => localRepositories.medications.suggestNames(search ?? ''),
    );

    function fieldError(field: keyof MedicationFields) {
        return invalidField === field ? fieldErrors[field] : undefined;
    }

    function change<K extends keyof Draft>(field: K, value: Draft[K]) {
        if (inFlight.current) {
            return;
        }

        setDraft((current) => ({ ...current, [field]: value }));
        setInvalidField(null);
        setFailedOperation(null);
    }

    async function write(action: Operation, perform: () => Promise<unknown>) {
        if (inFlight.current) {
            return;
        }

        inFlight.current = 'mutating';
        setOperation(action);
        setFailedOperation(null);

        try {
            await perform();
        } catch (error) {
            inFlight.current = null;
            setOperation(null);

            if (error instanceof LocalDataError && error.code === 'not_found') {
                setMissing(true);
            } else {
                setFailedOperation(action);
            }

            return;
        }

        setCompleted(action);
        onCommit();
    }

    function save() {
        if (inFlight.current) {
            return;
        }

        const { name, dosage, unit, startDate, endDate, cycle, intakeDays, breakDays } = draft;
        const fields: MedicationFields = {
            name, dosage, unit, startDate, endDate,
            intakeDays: cycle === 'daily' ? 1 : parseCycleDays(intakeDays),
            breakDays: cycle === 'daily' ? 0 : parseCycleDays(breakDays),
        };
        const validation = validateMedicationFields(fields);
        setSearchName('');

        if (!validation.valid) {
            setInvalidField(validation.field);

            return;
        }

        setInvalidField(null);
        void write('save', () => {
            if (id !== null) {
                return localRepositories.medications.update(id, fields);
            }

            const key = JSON.stringify(fields);

            if (previousCreate.current?.key !== key) {
                previousCreate.current = { key, input: { ...fields, id: newLocalId(), createdAtMs: Date.now() } };
            }

            return localRepositories.medications.create(previousCreate.current.input);
        });
    }

    function confirmDelete() {
        if (id === null || inFlight.current) {
            return;
        }

        inFlight.current = 'confirm';
        const release = () => {
            if (inFlight.current === 'confirm') {
                inFlight.current = null;
            }
        };
        Alert.alert('Удалить препарат?', 'Запись о приёме будет удалена.', [
            { text: 'Отмена', style: 'cancel', onPress: release },
            {
                text: 'Удалить',
                style: 'destructive',
                onPress: () => {
                    release();
                    void write('delete', () => localRepositories.medications.delete(id));
                },
            },
        ], { cancelable: true, onDismiss: release });
    }

    if (completed) {
        return (
            <View style={styles.actions}>
                <AppText color="ok">{completed === 'delete' ? 'Приём удалён.' : 'Приём сохранён.'}</AppText>
                <OutlineButton title="Назад" onPress={onCancel} />
            </View>
        );
    }

    if (missing) {
        return (
            <View style={styles.actions}>
                <AppText accessibilityRole="alert">Запись о приёме уже недоступна.</AppText>
                <OutlineButton title="Назад" onPress={onCancel} />
            </View>
        );
    }

    return (
        <View style={styles.form}>
            <View style={styles.group}>
                <MedicationField
                    label="Название"
                    editable={!busy}
                    value={draft.name}
                    error={fieldError('name')}
                    onChangeText={(name) => {
                        change('name', name);
                        setSearchName(name);
                    }}
                />
                {suggestions.status === 'ready' && suggestions.data.length > 0 && (
                    <View style={styles.suggestions}>
                        {suggestions.data.map((name) => (
                            <Pressable
                                accessibilityRole="button"
                                key={name}
                                style={({ pressed }) => [styles.suggestion, pressed && styles.pressed]}
                                onPress={() => {
                                    change('name', name);
                                    setSearchName('');
                                }}
                            >
                                <AppText>{name}</AppText>
                            </Pressable>
                        ))}
                    </View>
                )}
                {suggestions.status === 'error' && <AppText variant="label" color="muted">Подсказки недоступны.</AppText>}
            </View>
            <MedicationField
                label="Доза"
                editable={!busy}
                inputMode="decimal"
                value={draft.dosage}
                error={fieldError('dosage')}
                onChangeText={(dosage) => change('dosage', dosage)}
            />
            <View style={styles.group} pointerEvents={busy ? 'none' : 'auto'}>
                <AppText variant="label">Единица</AppText>
                <SegmentedControl options={MEDICATION_UNIT_OPTIONS} value={draft.unit} onChange={(unit) => change('unit', unit)} />
                {fieldError('unit') && <AppText variant="label" color="danger" accessibilityRole="alert">{fieldError('unit')}</AppText>}
            </View>
            <View style={styles.group}>
                <CalendarInput
                    mode="date"
                    label="Начало приёма"
                    disabled={busy}
                    value={draft.startDate}
                    onChange={(date) => change('startDate', date)}
                />
                {fieldError('startDate') && (
                    <AppText variant="label" color="danger" accessibilityRole="alert">{fieldError('startDate')}</AppText>
                )}
                <CalendarInput
                    mode="date"
                    label="Окончание приёма"
                    placeholder="Без даты"
                    disabled={busy}
                    value={draft.endDate}
                    fallbackValue={draft.startDate}
                    onChange={(date) => change('endDate', date)}
                />
                {fieldError('endDate') && (
                    <AppText variant="label" color="danger" accessibilityRole="alert">{fieldError('endDate')}</AppText>
                )}
                {draft.endDate !== null && (
                    <OutlineButton title="Очистить окончание" disabled={busy} onPress={() => change('endDate', null)} />
                )}
            </View>
            <View style={styles.group} pointerEvents={busy ? 'none' : 'auto'}>
                <AppText variant="label">Режим приёма</AppText>
                <SegmentedControl options={cycleOptions} value={draft.cycle} onChange={(cycle) => change('cycle', cycle)} />
            </View>
            {draft.cycle === 'cycle' && (
                <View style={styles.actions}>
                    <MedicationField
                        label="Дней приёма"
                        editable={!busy}
                        inputMode="numeric"
                        value={draft.intakeDays}
                        error={fieldError('intakeDays')}
                        onChangeText={(days) => change('intakeDays', days)}
                    />
                    <MedicationField
                        label="Дней перерыва"
                        editable={!busy}
                        inputMode="numeric"
                        value={draft.breakDays}
                        error={fieldError('breakDays')}
                        onChangeText={(days) => change('breakDays', days)}
                    />
                </View>
            )}
            <View style={styles.actions}>
                {failedOperation !== null && (
                    <AppText accessibilityRole="alert" color="danger">
                        {failedOperation === 'save' ? 'Не удалось сохранить препарат.' : 'Не удалось удалить препарат.'}
                    </AppText>
                )}
                <PrimaryButton
                    title={failedOperation === 'save' ? 'Повторить сохранение' : 'Сохранить'}
                    loading={operation === 'save'}
                    disabled={busy}
                    onPress={save}
                />
                <OutlineButton title="Отмена" disabled={busy} onPress={onCancel} />
                {id !== null && (
                    <BaseButton
                        title={failedOperation === 'delete' ? 'Повторить удаление' : 'Удалить препарат'}
                        background="transparent"
                        border={colors.danger}
                        textColor={colors.danger}
                        loading={operation === 'delete'}
                        disabled={busy}
                        onPress={confirmDelete}
                    />
                )}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    form: { gap: spacing.lg },
    group: { gap: spacing.xs },
    actions: { gap: spacing.sm },
    suggestions: {
        backgroundColor: colors.surface,
        borderColor: colors.line,
        borderRadius: radius.control,
        borderWidth: 1,
        overflow: 'hidden',
    },
    suggestion: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
    pressed: { backgroundColor: colors.primarySoft },
});
