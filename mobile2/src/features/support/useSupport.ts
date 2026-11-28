import { useEffect, useMemo, useSyncExternalStore } from 'react';

import { createSupportGateway } from '@/features/support/gateway';
import { SupportController, supportView } from '@/features/support/support-controller';

export function useSupport() {
    const controller = useMemo(() => new SupportController(createSupportGateway()), []);
    const state = useSyncExternalStore(controller.subscribe, controller.getState);

    useEffect(() => {
        void controller.load();
    }, [controller]);

    return {
        view: supportView(state),
        start: () => void controller.start(),
        reconcile: () => void controller.reconcile(),
        dismiss: () => void controller.dismiss(),
    };
}
