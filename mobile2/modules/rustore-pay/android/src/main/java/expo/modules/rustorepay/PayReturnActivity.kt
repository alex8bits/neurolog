package expo.modules.rustorepay

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import ru.rustore.sdk.pay.RuStorePayClient
import ru.rustore.sdk.pay.model.SdkTheme

/**
 * Invisible entry point for the bank return URI. It is separate from
 * MainActivity, so Expo Router never sees the callback. The intent is passed
 * to the SDK only for an existing local attempt; the result of the payment is
 * taken from the SDK, never from the URI. Nothing is logged.
 */
class PayReturnActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (savedInstanceState == null) {
            handle(intent)
        }
        finish()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handle(intent)
        finish()
    }

    private fun handle(intent: Intent?) {
        val data = intent?.data
        val action = decidePayReturn(
            action = intent?.action,
            scheme = data?.scheme,
            authority = data?.encodedAuthority,
            path = data?.encodedPath,
            expectedScheme = RuStorePayConfig.PAY_SCHEME,
            isTaskRoot = isTaskRoot,
            hasActiveAttempt = { PayAttemptGates.current.hasActiveAttempt(applicationContext) },
        )

        when (action) {
            // Only the checked URI goes on: extras and flags of the sender are dropped.
            PayReturnAction.CONTINUE_PAYMENT -> try {
                RuStorePayClient.instance.getIntentInteractor()
                    .proceedIntent(Intent(Intent.ACTION_VIEW, data), SdkTheme.LIGHT)
            } catch (_: Exception) {
                // SDK not initialized: the attempt is checked later by the user.
            }
            PayReturnAction.OPEN_APP -> openApp()
            PayReturnAction.CLOSE -> Unit
        }
    }

    private fun openApp() {
        val launch = packageManager.getLaunchIntentForPackage(packageName) ?: return
        startActivity(launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
}
