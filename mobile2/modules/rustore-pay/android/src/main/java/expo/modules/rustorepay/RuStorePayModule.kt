package expo.modules.rustorepay

import android.content.Context
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

/**
 * JS bridge of the support purchase. The module never accepts a SKU, price or
 * text from JS: the SKU is [RuStorePayConfig.PRODUCT_ID]. Work runs on a
 * private pool because `purchase` blocks until the payment sheet closes;
 * serialization is the coordinator's lock.
 */
class RuStorePayModule : Module() {
    override fun definition() = ModuleDefinition {
        Name("RuStorePay")

        AsyncFunction("getPendingSupport") { promise: Promise ->
            run(promise, fallback = true) { coordinator().hasPendingSupport() }
        }

        AsyncFunction("startSupportPurchase") { promise: Promise ->
            run(promise, fallback = SupportResult.PENDING.js) { coordinator().start().js }
        }

        AsyncFunction("reconcileSupportPurchase") { promise: Promise ->
            run(promise, fallback = SupportResult.PENDING.js) { coordinator().reconcile().js }
        }

        AsyncFunction("dismissPendingSupport") { promise: Promise ->
            SupportPurchaseRuntime.executor.execute {
                val dismissed = try {
                    coordinator().dismiss()
                } catch (_: Exception) {
                    promise.reject(DismissFailedException())
                    return@execute
                }
                if (dismissed) promise.resolve(null) else promise.reject(DismissBusyException())
            }
        }
    }

    private fun coordinator(): SupportPurchaseCoordinator {
        val context = appContext.reactContext ?: throw IllegalStateException()
        return SupportPurchaseRuntime.coordinator(context)
    }

    private fun run(promise: Promise, fallback: Any, block: () -> Any) {
        SupportPurchaseRuntime.executor.execute {
            val value = try {
                block()
            } catch (_: Exception) {
                // Unexpected failure: nothing is proven, so the attempt is treated as unresolved.
                fallback
            }
            promise.resolve(value)
        }
    }
}

private class DismissFailedException : CodedException("write_failed", "Payment attempt could not be removed", null)

private class DismissBusyException : CodedException("busy", "Another payment operation is running", null)

/** One coordinator per process, so a JS reload keeps the same lock. */
internal object SupportPurchaseRuntime {
    val executor: ExecutorService = Executors.newCachedThreadPool { task ->
        Thread(task, "rustore-pay").apply { isDaemon = true }
    }

    @Volatile
    private var instance: SupportPurchaseCoordinator? = null

    fun coordinator(context: Context): SupportPurchaseCoordinator =
        instance ?: synchronized(this) {
            instance ?: SupportPurchaseCoordinator(
                store = FilePayAttemptStore.forContext(context.applicationContext),
                sdk = RuStoreSupportPaySdk(),
                productId = RuStorePayConfig.PRODUCT_ID,
            ).also { instance = it }
        }
}
