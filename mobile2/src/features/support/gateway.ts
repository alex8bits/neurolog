import type { SupportGateway } from '@/features/support/types';
import {
    dismissPendingSupport,
    getPendingSupport,
    reconcileSupportPurchase,
    startSupportPurchase,
} from '../../../modules/rustore-pay';

const bridgeGateway: SupportGateway = {
    getPendingSupport,
    startSupportPurchase,
    reconcileSupportPurchase,
    dismissPendingSupport,
};

/** Единственная точка выбора реализации: реальный мост RuStore Pay. */
export function createSupportGateway(): SupportGateway {
    return bridgeGateway;
}
