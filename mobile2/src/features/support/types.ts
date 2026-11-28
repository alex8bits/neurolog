import type { SupportResult } from '../../../modules/rustore-pay';

export type { SupportResult };

/** Контракт моста оплаты. Реальная реализация подключается в `gateway.ts`. */
export interface SupportGateway {
    /** Локальное чтение без сети: есть ли незавершённая попытка. */
    getPendingSupport(): Promise<boolean>;
    startSupportPurchase(): Promise<SupportResult>;
    reconcileSupportPurchase(): Promise<SupportResult>;
    dismissPendingSupport(): Promise<void>;
}
