package expo.modules.rustorepay

import org.junit.Assert.assertEquals
import org.junit.Test

class PayReturnTest {
    private var gateCalls = 0

    private fun decide(
        action: String? = "android.intent.action.VIEW",
        scheme: String? = "neurologlocalpay",
        authority: String? = "rustore",
        path: String? = "/sdkPay/back",
        isTaskRoot: Boolean = false,
        hasAttempt: Boolean = true,
    ) = decidePayReturn(
        action = action,
        scheme = scheme,
        authority = authority,
        path = path,
        expectedScheme = "neurologlocalpay",
        isTaskRoot = isTaskRoot,
        hasActiveAttempt = { gateCalls++; hasAttempt },
    )

    @Test
    fun continuesOnlyAnExistingAttemptInsideTheAppTask() {
        assertEquals(PayReturnAction.CONTINUE_PAYMENT, decide())
        assertEquals(PayReturnAction.CLOSE, decide(hasAttempt = false))
    }

    @Test
    fun foreignOrMalformedUrisNeverReachTheSdk() {
        assertEquals(PayReturnAction.CLOSE, decide(scheme = "neurolog-local"))
        assertEquals(PayReturnAction.CLOSE, decide(authority = "user@rustore"))
        assertEquals(PayReturnAction.CLOSE, decide(path = "/sdkPay/back/extra"))
        assertEquals(PayReturnAction.OPEN_APP, decide(path = null, isTaskRoot = true))
        assertEquals(0, gateCalls)
    }

    @Test
    fun otherActionsWithTheExactUriNeverReachTheSdk() {
        assertEquals(PayReturnAction.CLOSE, decide(action = "android.intent.action.SEND"))
        assertEquals(PayReturnAction.CLOSE, decide(action = null))
        assertEquals(0, gateCalls)
    }

    @Test
    fun coldReturnWithoutAppTaskOpensTheAppWithoutTheSdk() {
        assertEquals(PayReturnAction.OPEN_APP, decide(isTaskRoot = true))
        assertEquals(0, gateCalls)
    }
}
