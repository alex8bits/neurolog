import { describe, expect, it, vi } from 'vitest';

import { SupportController, supportNotices, supportView } from '../src/features/support/support-controller';
import type { SupportGateway, SupportResult } from '../src/features/support/types';

function makeGateway(over: Partial<SupportGateway> = {}): SupportGateway {
    return {
        getPendingSupport: vi.fn(async () => false),
        startSupportPurchase: vi.fn(async (): Promise<SupportResult> => 'succeeded'),
        reconcileSupportPurchase: vi.fn(async (): Promise<SupportResult> => 'succeeded'),
        dismissPendingSupport: vi.fn(async () => undefined),
        ...over,
    };
}

describe('SupportController', () => {
    it('mount reads only local state and never starts or reconciles', async () => {
        const gateway = makeGateway({ getPendingSupport: vi.fn(async () => true) });
        const controller = new SupportController(gateway);
        await controller.load();

        expect(gateway.startSupportPurchase).not.toHaveBeenCalled();
        expect(gateway.reconcileSupportPurchase).not.toHaveBeenCalled();
        expect(controller.getState().pending).toBe(true);
    });

    it('pending attempt is reconciled on demand and succeeds', async () => {
        const gateway = makeGateway({ getPendingSupport: vi.fn(async () => true) });
        const controller = new SupportController(gateway);
        await controller.load();
        await controller.start();
        expect(gateway.startSupportPurchase).not.toHaveBeenCalled();

        await controller.reconcile();
        expect(controller.getState()).toMatchObject({ pending: false, notice: 'succeeded' });
    });

    it('unknown status offers dismiss, after which a new purchase is possible', async () => {
        const gateway = makeGateway({
            getPendingSupport: vi.fn(async () => true),
            reconcileSupportPurchase: vi.fn(async (): Promise<SupportResult> => 'pending'),
        });
        const controller = new SupportController(gateway);
        await controller.load();
        await controller.dismiss();
        expect(gateway.dismissPendingSupport).not.toHaveBeenCalled();

        await controller.reconcile();
        expect(controller.getState().notice).toBe('pending');
        expect(supportNotices.pending).toContain('историю покупок в RuStore');

        await controller.dismiss();
        expect(controller.getState().pending).toBe(false);
        await controller.start();
        expect(gateway.startSupportPurchase).toHaveBeenCalledTimes(1);
    });

    it('double press does not start a second purchase', async () => {
        const gateway = makeGateway();
        const controller = new SupportController(gateway);
        await controller.load();

        await Promise.all([controller.start(), controller.start()]);
        expect(gateway.startSupportPurchase).toHaveBeenCalledTimes(1);
        expect(controller.getState().busy).toBe(false);
    });
    it('reconcile error keeps the attempt unknown and allows dismiss', async () => {
        const gateway = makeGateway({
            getPendingSupport: vi.fn(async () => true),
            reconcileSupportPurchase: vi.fn(async () => {
                throw new Error('boom');
            }),
        });
        const controller = new SupportController(gateway);
        await controller.load();
        await controller.reconcile();

        expect(controller.getState()).toMatchObject({ pending: true, checked: true, notice: 'pending' });
        expect(supportView(controller.getState()).canDismiss).toBe(true);
    });

    it('unavailable after reconcile does not offer dismiss', async () => {
        const gateway = makeGateway({
            getPendingSupport: vi.fn(async () => true),
            reconcileSupportPurchase: vi.fn(async (): Promise<SupportResult> => 'unavailable'),
        });
        const controller = new SupportController(gateway);
        await controller.load();
        await controller.reconcile();

        const view = supportView(controller.getState());
        expect(view.canDismiss).toBe(false);
        expect(view.canReconcile).toBe(true);
        expect(controller.getState().notice).toBe('unavailable');
    });

    it('dismiss failure shows its own message, busy code distinguished', async () => {
        const dismissPendingSupport = vi.fn(async () => {
            throw Object.assign(new Error('x'), { code: 'busy' });
        });
        const gateway = makeGateway({
            getPendingSupport: vi.fn(async () => true),
            reconcileSupportPurchase: vi.fn(async (): Promise<SupportResult> => 'pending'),
            dismissPendingSupport,
        });
        const controller = new SupportController(gateway);
        await controller.load();
        await controller.reconcile();
        await controller.dismiss();
        expect(controller.getState()).toMatchObject({ pending: true, notice: 'dismissBusy' });

        dismissPendingSupport.mockRejectedValueOnce(new Error('other'));
        await controller.dismiss();
        expect(controller.getState().notice).toBe('dismissFailed');
    });

    it('parallel load reads local state once', async () => {
        const gateway = makeGateway();
        const controller = new SupportController(gateway);
        await Promise.all([controller.load(), controller.load()]);

        expect(gateway.getPendingSupport).toHaveBeenCalledTimes(1);
    });
});
