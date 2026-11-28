package expo.modules.rustorepay

internal const val ACTION_VIEW = "android.intent.action.VIEW"
internal const val PAY_RETURN_AUTHORITY = "rustore"
internal const val PAY_RETURN_PATH = "/sdkPay/back"

internal enum class PayReturnAction {
    /** Hand the intent to IntentInteractor.proceedIntent: a live attempt sits in this task. */
    CONTINUE_PAYMENT,

    /** No app task to return to: open the app normally, without the callback URI. */
    OPEN_APP,

    /** Just finish and reveal the app task underneath. */
    CLOSE,
}

/**
 * Callback routing without Android types so it can be unit-tested.
 * Only `<payScheme>://rustore/sdkPay/back` (query allowed) is a callback.
 * As the task root there is no PayActivity to continue (the SDK keeps the
 * payment state in memory of that task), so the app opens normally and the
 * attempt is checked later by an explicit user action.
 */
internal fun decidePayReturn(
    action: String?,
    scheme: String?,
    authority: String?,
    path: String?,
    expectedScheme: String,
    isTaskRoot: Boolean,
    hasActiveAttempt: () -> Boolean,
): PayReturnAction {
    val fallback = if (isTaskRoot) PayReturnAction.OPEN_APP else PayReturnAction.CLOSE
    val isCallback = action == ACTION_VIEW &&
        scheme == expectedScheme &&
        authority == PAY_RETURN_AUTHORITY &&
        path == PAY_RETURN_PATH

    if (!isCallback || isTaskRoot) {
        return fallback
    }

    return if (hasActiveAttempt()) PayReturnAction.CONTINUE_PAYMENT else fallback
}
