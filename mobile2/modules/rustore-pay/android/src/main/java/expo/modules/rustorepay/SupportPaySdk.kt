package expo.modules.rustorepay

/** Results the bridge returns to JS (`SupportResult` in index.ts). */
internal enum class SupportResult(val js: String) {
    SUCCEEDED("succeeded"),
    CANCELLED("cancelled"),
    PENDING("pending"),
    UNAVAILABLE("unavailable"),
    FAILED("failed"),
    NONE("none"),
}

/** Purchase statuses reduced to what decides the support result. */
internal enum class PurchaseState {
    /** CONFIRMED: paid. */
    CONFIRMED,

    /** CANCELLED: cancelled by the buyer. */
    CANCELLED,

    /** REJECTED or EXPIRED: definitively not paid. */
    DECLINED,

    /** INVOICE_CREATED, PROCESSING, EXECUTING, PAID and anything else: not proven. */
    UNSETTLED,
}

/** A purchase as reported by the SDK, only the fields used for matching. */
internal data class PurchaseSnapshot(
    val purchaseId: String?,
    val orderId: String?,
    val productId: String?,
    val state: PurchaseState,
)

/** Events the SDK reports while the payment sheet is open. May arrive on any thread. */
internal interface PurchaseEvents {
    fun onPurchaseCreated(purchaseId: String)
}

/** How a `purchase` call ended, without any SDK payload. */
internal sealed class PurchaseOutcome {
    /** The SDK reported a finished purchase; its status still has to be checked. */
    data class Completed(val purchaseId: String, val orderId: String?, val productId: String?) : PurchaseOutcome()

    /** ProductPurchaseCancelled: the sheet closed before a result. */
    data class Cancelled(val purchaseId: String?) : PurchaseOutcome()

    /** ProductPurchaseException or another error of the call. */
    data class Failed(val purchaseId: String?, val network: Boolean) : PurchaseOutcome()

    /** The call did not finish in time: nothing is known. */
    object Unknown : PurchaseOutcome()
}

/**
 * Narrow port to RuStore Pay so the coordinator is tested with a stub.
 * [getPurchase] and [getConsumablePurchases] throw when the status could not
 * be fetched; [isPurchaseAvailable] throws on a network failure.
 */
internal interface SupportPaySdk {
    fun isPurchaseAvailable(): Boolean

    fun purchase(productId: String, orderId: String, events: PurchaseEvents): PurchaseOutcome

    fun getPurchase(purchaseId: String): PurchaseSnapshot

    fun getConsumablePurchases(): List<PurchaseSnapshot>
}
