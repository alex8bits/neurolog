package expo.modules.rustorepay

import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException
import java.util.concurrent.atomic.AtomicReference
import ru.rustore.sdk.core.tasks.Task
import ru.rustore.sdk.pay.PurchaseInteractor
import ru.rustore.sdk.pay.RuStorePayClient
import ru.rustore.sdk.pay.callback.PurchaseEventListener
import ru.rustore.sdk.pay.model.InvoiceId
import ru.rustore.sdk.pay.model.OrderId
import ru.rustore.sdk.pay.model.PreferredPurchaseType
import ru.rustore.sdk.pay.model.ProductId
import ru.rustore.sdk.pay.model.ProductPurchase
import ru.rustore.sdk.pay.model.ProductPurchaseParams
import ru.rustore.sdk.pay.model.ProductPurchaseStatus
import ru.rustore.sdk.pay.model.ProductType
import ru.rustore.sdk.pay.model.Purchase
import ru.rustore.sdk.pay.model.PurchaseAvailabilityResult
import ru.rustore.sdk.pay.model.PurchaseId
import ru.rustore.sdk.pay.model.Quantity
import ru.rustore.sdk.pay.model.RuStorePaymentException
import ru.rustore.sdk.pay.model.SdkTheme

/**
 * Thin adapter over RuStore Pay SDK 11.2.0. `purchase` gets only the SKU,
 * quantity 1 and our random order id: no developer payload, app user id or
 * e-mail. One-step payment; holds are never confirmed or cancelled here.
 * Calls block the caller's (background) thread.
 */
internal class RuStoreSupportPaySdk : SupportPaySdk {
    private val interactor: PurchaseInteractor
        get() = RuStorePayClient.instance.getPurchaseInteractor()

    override fun isPurchaseAvailable(): Boolean =
        interactor.getPurchaseAvailability().awaitWithin(QUERY_TIMEOUT_SECONDS) is PurchaseAvailabilityResult.Available

    override fun purchase(productId: String, orderId: String, events: PurchaseEvents): PurchaseOutcome {
        val params = ProductPurchaseParams(
            productId = ProductId(productId),
            quantity = Quantity(1),
            orderId = OrderId(orderId),
        )
        val listener = object : PurchaseEventListener {
            override fun onPurchaseCreated(purchaseId: PurchaseId, invoiceId: InvoiceId) {
                events.onPurchaseCreated(purchaseId.value)
            }

            override fun onPaymentStarted(purchaseId: PurchaseId, invoiceId: InvoiceId) {
                events.onPurchaseCreated(purchaseId.value)
            }

            override fun onPaymentCompleted(purchaseId: PurchaseId, invoiceId: InvoiceId) = Unit

            override fun onPaymentFailed(purchaseId: PurchaseId?, invoiceId: InvoiceId?) = Unit

            override fun onPurchaseCancelled(purchaseId: PurchaseId?, invoiceId: InvoiceId?) = Unit
        }

        return try {
            val result = interactor
                .purchase(params, PreferredPurchaseType.ONE_STEP, SdkTheme.LIGHT, listener)
                .awaitWithin(PURCHASE_TIMEOUT_SECONDS)
            PurchaseOutcome.Completed(
                purchaseId = result.purchaseId.value,
                orderId = result.orderId?.value,
                productId = result.productId.value,
            )
        } catch (_: TimeoutException) {
            PurchaseOutcome.Unknown
        } catch (error: RuStorePaymentException.ProductPurchaseCancelled) {
            PurchaseOutcome.Cancelled(error.purchaseId?.value)
        } catch (error: RuStorePaymentException.ProductPurchaseException) {
            PurchaseOutcome.Failed(error.purchaseId?.value, network = false)
        } catch (_: RuStorePaymentException.RuStorePaymentNetworkException) {
            PurchaseOutcome.Failed(null, network = true)
        } catch (_: Exception) {
            // Unrecognized error: the sheet may have been shown, so nothing is proven.
            PurchaseOutcome.Unknown
        }
    }

    override fun getPurchase(purchaseId: String): PurchaseSnapshot =
        interactor.getPurchase(PurchaseId(purchaseId)).awaitWithin(QUERY_TIMEOUT_SECONDS).toSnapshot()

    override fun getConsumablePurchases(): List<PurchaseSnapshot> =
        interactor
            .getPurchases(ProductType.CONSUMABLE_PRODUCT, null, null)
            .awaitWithin(QUERY_TIMEOUT_SECONDS)
            .map { it.toSnapshot() }

    private companion object {
        const val QUERY_TIMEOUT_SECONDS = 60L

        /** The sheet may stay open while the user pays in a bank app. */
        const val PURCHASE_TIMEOUT_SECONDS = 30L * 60L
    }
}

private fun Purchase.toSnapshot(): PurchaseSnapshot {
    val product = this as? ProductPurchase
    return PurchaseSnapshot(
        purchaseId = purchaseId?.value,
        orderId = orderId?.value,
        // Only a product purchase can match our SKU.
        productId = product?.productId?.value,
        state = when (product?.status) {
            ProductPurchaseStatus.CONFIRMED -> PurchaseState.CONFIRMED
            ProductPurchaseStatus.CANCELLED -> PurchaseState.CANCELLED
            ProductPurchaseStatus.REJECTED, ProductPurchaseStatus.EXPIRED -> PurchaseState.DECLINED
            else -> PurchaseState.UNSETTLED
        },
    )
}

/** Waits for the task on the current thread; a timeout or an interrupt is reported as [TimeoutException]. */
private fun <T> Task<T>.awaitWithin(seconds: Long): T {
    val latch = CountDownLatch(1)
    val value = AtomicReference<Result<T>>()
    addOnSuccessListener { result ->
        value.set(Result.success(result))
        latch.countDown()
    }
    addOnFailureListener { error ->
        value.set(Result.failure(error))
        latch.countDown()
    }
    val finished = try {
        latch.await(seconds, TimeUnit.SECONDS)
    } catch (_: InterruptedException) {
        // Keep the interrupt for the caller; the outcome stays unknown.
        Thread.currentThread().interrupt()
        false
    }
    if (!finished) {
        throw TimeoutException()
    }
    return value.get().getOrThrow()
}
