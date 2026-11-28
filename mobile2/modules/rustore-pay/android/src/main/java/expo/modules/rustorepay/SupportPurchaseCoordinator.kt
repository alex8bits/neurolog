package expo.modules.rustorepay

import java.util.UUID
import java.util.concurrent.locks.ReentrantLock

/**
 * Lifecycle of the single support purchase attempt.
 *
 * - All operations share one lock. A start or a check that finds the lock
 *   taken answers `pending` at once instead of queueing, so a double tap can
 *   never start a second payment after the first one finished.
 * - The attempt (SKU, random order id, time) is written before `purchase`,
 *   the purchase id is added as soon as the SDK reports it.
 * - The attempt is removed only when the outcome is proven by the SDK, when it
 *   is established that no purchase was created, or by [dismiss].
 * - [reconcile] only reads statuses; nothing here starts a purchase except [start].
 *
 * Results carry no identifiers and nothing is logged.
 */
internal class SupportPurchaseCoordinator(
    private val store: PayAttemptStore,
    private val sdk: SupportPaySdk,
    private val productId: String,
    private val newOrderId: () -> String = { UUID.randomUUID().toString() },
    private val clock: () -> Long = System::currentTimeMillis,
) {
    private val lock = ReentrantLock()

    /** Local read only, never the SDK. An operation in progress counts as pending. */
    fun hasPendingSupport(): Boolean {
        if (!lock.tryLock()) return true
        try {
            return try {
                store.read() != null
            } catch (_: Exception) {
                true
            }
        } finally {
            lock.unlock()
        }
    }

    fun start(): SupportResult {
        if (!lock.tryLock()) return SupportResult.PENDING
        try {
            return startLocked()
        } finally {
            lock.unlock()
        }
    }

    fun reconcile(): SupportResult {
        if (!lock.tryLock()) return SupportResult.PENDING
        try {
            return reconcileLocked()
        } finally {
            lock.unlock()
        }
    }

    /**
     * Explicit «Забыть платёж». Returns false without touching the attempt while
     * another operation runs; throws when the disk refuses.
     */
    fun dismiss(): Boolean {
        if (!lock.tryLock()) return false
        try {
            store.clear()
            return true
        } finally {
            lock.unlock()
        }
    }

    private fun startLocked(): SupportResult {
        val existing = try {
            store.read()
        } catch (_: Exception) {
            return SupportResult.PENDING
        }
        if (existing != null) return SupportResult.PENDING

        val available = try {
            sdk.isPurchaseAvailable()
        } catch (_: Exception) {
            false
        }
        if (!available) return SupportResult.UNAVAILABLE

        val attempt = PayAttempt(
            productId = productId,
            orderId = newOrderId(),
            purchaseId = null,
            createdAtMillis = clock(),
        )
        try {
            store.write(attempt)
        } catch (_: Exception) {
            clearQuietly()
            return SupportResult.FAILED
        }

        val tracker = AttemptTracker(attempt)
        val outcome = try {
            sdk.purchase(attempt.productId, attempt.orderId, tracker)
        } catch (_: Exception) {
            PurchaseOutcome.Unknown
        }

        if (tracker.ambiguous) return SupportResult.PENDING
        val known = tracker.attempt

        return when (outcome) {
            is PurchaseOutcome.Completed -> {
                val foreign = (outcome.orderId != null && outcome.orderId != known.orderId) ||
                    (outcome.productId != null && outcome.productId != known.productId)
                if (foreign) SupportResult.PENDING else settleWithId(known, outcome.purchaseId)
            }
            is PurchaseOutcome.Cancelled ->
                if (outcome.purchaseId == null && known.purchaseId == null) {
                    // The sheet closed before the SDK created a purchase: there is no
                    // invoice, so no payment could have started.
                    concludeFinal(SupportResult.CANCELLED)
                } else {
                    settleWithId(known, outcome.purchaseId)
                }
            is PurchaseOutcome.Failed ->
                if (outcome.purchaseId == null && known.purchaseId == null) {
                    concludeFinal(if (outcome.network) SupportResult.UNAVAILABLE else SupportResult.FAILED)
                } else {
                    settleWithId(known, outcome.purchaseId)
                }
            PurchaseOutcome.Unknown -> SupportResult.PENDING
        }
    }

    private fun reconcileLocked(): SupportResult {
        val attempt = try {
            store.read()
        } catch (_: Exception) {
            return SupportResult.PENDING
        } ?: return SupportResult.NONE

        attempt.purchaseId?.let { return verifyById(attempt, it) }

        val purchases = try {
            sdk.getConsumablePurchases()
        } catch (_: Exception) {
            return SupportResult.PENDING
        }
        val match = purchases
            .filter { it.orderId == attempt.orderId && it.productId == attempt.productId }
            .singleOrNull()
            ?: return SupportResult.PENDING

        val result = conclude(match.state)
        if (result == SupportResult.PENDING) {
            match.purchaseId?.let { persistPurchaseId(attempt, it) }
        }
        return result
    }

    /** The SDK reported [reported] (may be null when only the listener gave an id). */
    private fun settleWithId(attempt: PayAttempt, reported: String?): SupportResult {
        val stored = attempt.purchaseId
        if (stored != null && reported != null && stored != reported) {
            return SupportResult.PENDING
        }
        val purchaseId = reported ?: stored ?: return SupportResult.PENDING
        val known = if (stored == null) persistPurchaseId(attempt, purchaseId) else attempt
        return verifyById(known, purchaseId)
    }

    private fun verifyById(attempt: PayAttempt, purchaseId: String): SupportResult {
        val purchase = try {
            sdk.getPurchase(purchaseId)
        } catch (_: Exception) {
            return SupportResult.PENDING
        }
        val matches = purchase.purchaseId == purchaseId &&
            purchase.orderId == attempt.orderId &&
            purchase.productId == attempt.productId
        return if (matches) conclude(purchase.state) else SupportResult.PENDING
    }

    private fun conclude(state: PurchaseState): SupportResult = when (state) {
        PurchaseState.CONFIRMED -> concludeFinal(SupportResult.SUCCEEDED)
        PurchaseState.CANCELLED -> concludeFinal(SupportResult.CANCELLED)
        PurchaseState.DECLINED -> concludeFinal(SupportResult.FAILED)
        PurchaseState.UNSETTLED -> SupportResult.PENDING
    }

    /**
     * The outcome is proven; a failed delete leaves the attempt for the next
     * check, which proves the same outcome again.
     */
    private fun concludeFinal(result: SupportResult): SupportResult {
        clearQuietly()
        return result
    }

    private fun persistPurchaseId(attempt: PayAttempt, purchaseId: String): PayAttempt {
        if (attempt.purchaseId != null) return attempt
        // Kept in memory even when it cannot be stored, so this operation still checks it.
        val updated = attempt.copy(purchaseId = purchaseId)
        if (!PayAttemptCodec.isStorable(purchaseId)) return updated
        try {
            store.write(updated)
        } catch (_: Exception) {
            // The id stays known for this operation; a later check falls back to the order id.
        }
        return updated
    }

    private fun clearQuietly() {
        try {
            store.clear()
        } catch (_: Exception) {
            // Kept on disk: the next check resolves it again.
        }
    }

    /** Stores the purchase id from `onPurchaseCreated` before the final answer. */
    private inner class AttemptTracker(initial: PayAttempt) : PurchaseEvents {
        @Volatile
        var attempt: PayAttempt = initial
            private set

        @Volatile
        var ambiguous: Boolean = false
            private set

        @Synchronized
        override fun onPurchaseCreated(purchaseId: String) {
            val current = attempt.purchaseId
            if (current != null) {
                if (current != purchaseId) ambiguous = true
                return
            }
            attempt = persistPurchaseId(attempt, purchaseId)
        }
    }
}
