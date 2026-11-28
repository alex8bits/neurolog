import type { SupportGateway, SupportResult } from '@/features/support/types';

export type SupportNotice =
    | 'succeeded' | 'cancelled' | 'unavailable' | 'failed' | 'pending' | 'dismissBusy' | 'dismissFailed';

export type SupportState = {
    loaded: boolean;
    /** Есть незавершённая попытка. */
    pending: boolean;
    /** Статус прошлой попытки проверялся и остался неустановленным. */
    checked: boolean;
    /** Идёт запрос: все действия заблокированы. */
    busy: boolean;
    notice: SupportNotice | null;
};

export const supportNotices: Record<SupportNotice, string> = {
    succeeded: 'Спасибо за поддержку!',
    cancelled: 'Платёж отменён',
    unavailable: 'Оплата сейчас недоступна. Проверьте подключение к интернету и наличие RuStore',
    failed: 'Не удалось провести платёж. Попробуйте позже',
    dismissBusy: 'Платёж ещё выполняется. Попробуйте позже',
    dismissFailed: 'Не удалось забыть платёж. Попробуйте ещё раз',
    pending: 'Не удалось узнать результат прошлого платежа. Проверьте историю покупок в RuStore',
};

export const initialSupportState: SupportState = {
    loaded: false, pending: false, checked: false, busy: false, notice: null,
};

export type SupportView = {
    message: string | null;
    tone: 'ok' | 'danger' | 'muted';
    pending: boolean;
    checked: boolean;
    canStart: boolean;
    canReconcile: boolean;
    canDismiss: boolean;
    busy: boolean;
};

function noticeTone(notice: SupportNotice | null): 'ok' | 'danger' | 'muted' {
    if (notice === 'succeeded') {
        return 'ok';
    }

    return notice === 'cancelled' || notice === 'pending' ? 'muted' : 'danger';
}

export function supportView(state: SupportState): SupportView {
    const idle = state.loaded && !state.busy;

    return {
        message: state.notice === null ? null : supportNotices[state.notice],
        tone: noticeTone(state.notice),
        pending: state.pending,
        checked: state.checked,
        canStart: idle && !state.pending,
        canReconcile: idle && state.pending,
        canDismiss: idle && state.pending && state.checked,
        busy: state.busy,
    };
}

/** Применяет итог проверки или покупки к состоянию (чистая функция). */
export function applyResult(state: SupportState, result: SupportResult, afterReconcile: boolean): SupportState {
    const base = { ...state, busy: false };

    switch (result) {
        case 'succeeded':
            return { ...base, pending: false, checked: false, notice: 'succeeded' };
        case 'cancelled':
            return { ...base, pending: false, checked: false, notice: 'cancelled' };
        case 'failed':
            return { ...base, pending: false, checked: false, notice: 'failed' };
        case 'none':
            return { ...base, pending: false, checked: false, notice: null };
        case 'pending':
            return { ...base, pending: true, checked: true, notice: 'pending' };
        case 'unavailable':
            return afterReconcile
                ? { ...base, pending: true, notice: 'unavailable' }
                : { ...base, notice: 'unavailable' };
    }
}

/** Контроллер экрана без React: монтирование читает только локальное состояние. */
export class SupportController {
    private state = initialSupportState;
    private loading = false;
    private readonly listeners = new Set<() => void>();

    constructor(private readonly gateway: SupportGateway) {}

    getState = (): SupportState => this.state;

    subscribe = (listener: () => void): (() => void) => {
        this.listeners.add(listener);

        return () => this.listeners.delete(listener);
    };

    /** Единственное, что вызывается при монтировании: локальное чтение. */
    async load(): Promise<void> {
        if (this.loading || this.state.loaded) {
            return;
        }

        this.loading = true;
        let pending = false;

        try {
            pending = await this.gateway.getPendingSupport();
        } catch {
            pending = false;
        }

        this.loading = false;
        this.set({ ...this.state, loaded: true, pending });
    }

    async start(): Promise<void> {
        if (!supportView(this.state).canStart) {
            return;
        }

        this.set({ ...this.state, busy: true, notice: null });

        let result: SupportResult = 'failed';

        try {
            result = await this.gateway.startSupportPurchase();
        } catch {
            result = 'failed';
        }

        this.set(applyResult(this.state, result, false));
    }

    async reconcile(): Promise<void> {
        if (!supportView(this.state).canReconcile) {
            return;
        }

        this.set({ ...this.state, busy: true, notice: null });

        let result: SupportResult = 'pending';

        try {
            result = await this.gateway.reconcileSupportPurchase();
        } catch {
            result = 'pending';
        }

        this.set(applyResult(this.state, result, true));
    }

    async dismiss(): Promise<void> {
        if (!supportView(this.state).canDismiss) {
            return;
        }

        this.set({ ...this.state, busy: true });

        try {
            await this.gateway.dismissPendingSupport();
            this.set({ ...this.state, busy: false, pending: false, checked: false, notice: null });
        } catch (error) {
            const busy = (error as { code?: unknown } | null)?.code === 'busy';

            this.set({ ...this.state, busy: false, notice: busy ? 'dismissBusy' : 'dismissFailed' });
        }
    }

    private set(next: SupportState): void {
        this.state = next;
        this.listeners.forEach((listener) => listener());
    }
}
