import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { createQuickEntry } from '@/features/journal/quick-entry';
import type { QuickEntryState } from '@/features/journal/quick-entry';
import { readDeviceTimeSnapshot } from '@/platform/device-time';
import { notifyLocalChange } from '@/state/local-revisions';
import { localRepositories, newLocalId } from '@/storage/local';
import { spacing } from '@/theme/tokens';

export function QuickRecordButton() {
    const [state, setState] = useState<QuickEntryState>({ status: 'idle' });
    const [record] = useState(() => createQuickEntry({
        readTime: readDeviceTimeSnapshot,
        newId: newLocalId,
        create: localRepositories.seizures.create,
        onCommit: () => notifyLocalChange('seizures'),
    }, setState));
    const failed = state.status === 'time_error' || state.status === 'write_error';

    return (
        <View style={styles.controls}>
            <PrimaryButton
                title={failed ? 'Повторить' : 'Записать приступ'}
                loading={state.status === 'saving'}
                onPress={record}
            />
            {state.status === 'saved' && (
                <AppText color="ok" accessibilityLiveRegion="polite">
                    Записано {state.seizure.localDate} в {state.seizure.localTime.slice(0, 8)}
                </AppText>
            )}
            {failed && (
                <AppText color="danger" accessibilityLiveRegion="polite">
                    {state.status === 'time_error'
                        ? 'Не удалось определить время и часовой пояс устройства.'
                        : 'Не удалось сохранить приступ.'}
                </AppText>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    controls: { gap: spacing.xs },
});
