package expo.modules.rustorepay

import android.content.Context

/**
 * Answers whether a locally stored support purchase attempt exists. The bank
 * callback reaches the SDK only when it does. Must be cheap and must not start
 * a purchase or any SDK call.
 */
fun interface PayAttemptGate {
    fun hasActiveAttempt(context: Context): Boolean
}

/**
 * Gate used by [PayReturnActivity]. By default it reads the attempt file
 * itself ([StoredPayAttemptGate]), so a cold bank return works before the JS
 * module is loaded. [NO_ATTEMPT] keeps every callback away from the SDK.
 */
object PayAttemptGates {
    val NO_ATTEMPT = PayAttemptGate { false }

    @Volatile
    var current: PayAttemptGate = StoredPayAttemptGate
}
