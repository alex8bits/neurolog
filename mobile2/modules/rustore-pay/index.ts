import { requireOptionalNativeModule } from 'expo';

/**
 * Contract of the voluntary support purchase (ADR step 6). The native module
 * `RuStorePay` owns the SKU; JS only receives normalized results.
 */
export type SupportResult =
    'succeeded' | 'cancelled' | 'pending' | 'unavailable' | 'failed' | 'none';

interface RuStorePayNativeModule {
    getPendingSupport(): Promise<boolean>;
    startSupportPurchase(): Promise<string>;
    reconcileSupportPurchase(): Promise<string>;
    dismissPendingSupport(): Promise<void>;
}

const RESULTS: readonly SupportResult[] = [
    'succeeded',
    'cancelled',
    'pending',
    'unavailable',
    'failed',
    'none',
];

let loaded = false;
let nativeModule: RuStorePayNativeModule | null = null;

/** Loaded on first use, so importing the bridge never touches native code. */
function native(): RuStorePayNativeModule | null {
    if (!loaded) {
        loaded = true;

        try {
            nativeModule =
                requireOptionalNativeModule<RuStorePayNativeModule>(
                    'RuStorePay',
                );
        } catch {
            nativeModule = null;
        }
    }

    return nativeModule;
}

function toResult(value: unknown, fallback: SupportResult): SupportResult {
    return RESULTS.find((result) => result === value) ?? fallback;
}

/** Local read only: is there an unresolved attempt. */
export async function getPendingSupport(): Promise<boolean> {
    const module = native();

    if (module === null) {
        return false;
    }

    return (await module.getPendingSupport()) === true;
}

/** Starts a new purchase; answers `pending` while another attempt is unresolved. */
export async function startSupportPurchase(): Promise<SupportResult> {
    const module = native();

    if (module === null) {
        return 'unavailable';
    }

    return toResult(await module.startSupportPurchase(), 'pending');
}

/** Checks the previous attempt; never starts a purchase. */
export async function reconcileSupportPurchase(): Promise<SupportResult> {
    const module = native();

    if (module === null) {
        return 'unavailable';
    }

    return toResult(await module.reconcileSupportPurchase(), 'pending');
}

/** Explicit «Забыть платёж»: removes the unresolved attempt. Rejects when it could not. */
export async function dismissPendingSupport(): Promise<void> {
    const module = native();

    if (module === null) {
        return;
    }

    await module.dismissPendingSupport();
}
