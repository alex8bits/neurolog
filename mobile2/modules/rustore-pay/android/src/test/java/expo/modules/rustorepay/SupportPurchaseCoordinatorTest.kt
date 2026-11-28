package expo.modules.rustorepay

import java.io.IOException
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

private const val SKU = "support_project"

private class MemoryStore(private val log: MutableList<String>) : PayAttemptStore {
    var saved: ByteArray? = null
    var failWrites = false
    var unreadable = false

    val attempt: PayAttempt? get() = saved?.let(PayAttemptCodec::decode)

    override fun read(): PayAttempt? {
        if (unreadable) throw UnreadableAttemptException()
        return attempt
    }

    override fun write(attempt: PayAttempt) {
        if (failWrites) throw IOException("disk full")
        log += "write:${attempt.purchaseId ?: "-"}"
        saved = PayAttemptCodec.encode(attempt)
    }

    override fun clear() {
        log += "clear"
        unreadable = false
        saved = null
    }
}

private class StubSdk(private val log: MutableList<String>) : SupportPaySdk {
    var available = true
    var createdId: String? = "p1"
    var outcome: (orderId: String) -> PurchaseOutcome = { PurchaseOutcome.Completed("p1", it, SKU) }
    var statuses = mutableMapOf<String, (PayAttempt) -> PurchaseSnapshot>()
    var lookupFails = false
    var list: (PayAttempt) -> List<PurchaseSnapshot> = { emptyList() }
    var attemptForLookup: () -> PayAttempt? = { null }
    var beforeResult: () -> Unit = {}
    var purchases = 0

    override fun isPurchaseAvailable(): Boolean = available

    override fun purchase(productId: String, orderId: String, events: PurchaseEvents): PurchaseOutcome {
        purchases++
        log += "purchase:$productId"
        createdId?.let(events::onPurchaseCreated)
        beforeResult()
        return outcome(orderId)
    }

    override fun getPurchase(purchaseId: String): PurchaseSnapshot {
        log += "getPurchase"
        if (lookupFails) throw IOException("offline")
        val attempt = attemptForLookup() ?: throw IOException("unknown")
        return statuses[purchaseId]?.invoke(attempt) ?: throw IOException("unknown")
    }

    override fun getConsumablePurchases(): List<PurchaseSnapshot> {
        log += "getPurchases"
        if (lookupFails) throw IOException("offline")
        return list(attemptForLookup() ?: return emptyList())
    }
}

class SupportPurchaseCoordinatorTest {
    private val log = mutableListOf<String>()
    private val store = MemoryStore(log)
    private var lastAttempt: PayAttempt? = null
    private val sdk = StubSdk(log).apply {
        attemptForLookup = { store.attempt ?: lastAttempt }
    }
    private var orders = 0
    private val coordinator = newCoordinator()

    private fun newCoordinator() = SupportPurchaseCoordinator(
        store = store,
        sdk = sdk,
        productId = SKU,
        newOrderId = { "order-${++orders}" },
        clock = { 1_000L },
    )

    private fun status(state: PurchaseState, id: String = "p1") = { attempt: PayAttempt ->
        PurchaseSnapshot(id, attempt.orderId, attempt.productId, state)
    }

    private fun rememberAttempt() {
        sdk.beforeResult = { lastAttempt = store.attempt }
    }

    @Test
    fun confirmedPurchaseSucceedsAfterWritingTheAttemptAndItsIdFirst() {
        rememberAttempt()
        sdk.statuses["p1"] = status(PurchaseState.CONFIRMED)

        assertEquals(SupportResult.SUCCEEDED, coordinator.start())
        assertEquals(listOf("write:-", "purchase:$SKU", "write:p1", "getPurchase", "clear"), log)
        assertNull(store.attempt)
        assertEquals(PayAttempt(SKU, "order-1", "p1", 1_000L), lastAttempt)
    }

    @Test
    fun repeatedSupportNeedsANewExplicitStartWithANewOrderId() {
        rememberAttempt()
        sdk.statuses["p1"] = status(PurchaseState.CONFIRMED)
        coordinator.start()
        val first = lastAttempt!!.orderId

        assertEquals(SupportResult.SUCCEEDED, coordinator.start())
        assertNotEquals(first, lastAttempt!!.orderId)
        assertEquals(2, sdk.purchases)
    }

    @Test
    fun doubleTapWhilePaymentIsOpenNeverStartsASecondPurchase() {
        val sheetOpen = CountDownLatch(1)
        val closeSheet = CountDownLatch(1)
        sdk.statuses["p1"] = status(PurchaseState.CONFIRMED)
        sdk.beforeResult = {
            lastAttempt = store.attempt
            sheetOpen.countDown()
            closeSheet.await(5, TimeUnit.SECONDS)
        }
        var first: SupportResult? = null
        val worker = Thread { first = coordinator.start() }.apply { start() }
        assertTrue(sheetOpen.await(5, TimeUnit.SECONDS))

        assertEquals(SupportResult.PENDING, coordinator.start())
        assertEquals(SupportResult.PENDING, coordinator.reconcile())
        assertTrue(coordinator.hasPendingSupport())
        assertFalse(coordinator.dismiss())

        closeSheet.countDown()
        worker.join(5_000)
        assertEquals(SupportResult.SUCCEEDED, first)
        assertEquals(1, sdk.purchases)
    }

    @Test
    fun storedAttemptBlocksANewStartWithoutCallingTheSdk() {
        store.write(PayAttempt(SKU, "old", null, 1L))
        log.clear()

        assertEquals(SupportResult.PENDING, coordinator.start())
        assertTrue(log.isEmpty())
        assertTrue(coordinator.hasPendingSupport())
    }

    @Test
    fun closingTheSheetBeforeAPurchaseExistsIsAFinalCancel() {
        sdk.createdId = null
        sdk.outcome = { PurchaseOutcome.Cancelled(null) }

        assertEquals(SupportResult.CANCELLED, coordinator.start())
        assertFalse(log.contains("getPurchase"))
        assertNull(store.attempt)
    }

    @Test
    fun cancelAfterThePurchaseExistedIsCheckedOnceByItsId() {
        rememberAttempt()
        sdk.outcome = { PurchaseOutcome.Cancelled("p1") }
        sdk.statuses["p1"] = status(PurchaseState.CANCELLED)
        assertEquals(SupportResult.CANCELLED, coordinator.start())
        assertNull(store.attempt)

        sdk.statuses["p1"] = status(PurchaseState.DECLINED)
        assertEquals(SupportResult.FAILED, coordinator.start())
        assertNull(store.attempt)
    }

    @Test
    fun cancelWhosePaymentStatusIsNotSettledStaysPending() {
        rememberAttempt()
        sdk.outcome = { PurchaseOutcome.Cancelled(null) }
        sdk.statuses["p1"] = status(PurchaseState.UNSETTLED)

        assertEquals(SupportResult.PENDING, coordinator.start())
        assertEquals("p1", store.attempt?.purchaseId)
    }

    @Test
    fun diskFailureBeforeTheStartNeverCallsPurchase() {
        store.failWrites = true

        assertEquals(SupportResult.FAILED, coordinator.start())
        assertEquals(0, sdk.purchases)
    }

    @Test
    fun unavailableRuStoreOrNetworkFailureBeforeThePurchaseLeavesNoAttempt() {
        sdk.available = false
        assertEquals(SupportResult.UNAVAILABLE, coordinator.start())
        assertEquals(0, sdk.purchases)

        sdk.available = true
        sdk.createdId = null
        sdk.outcome = { PurchaseOutcome.Failed(null, network = true) }
        assertEquals(SupportResult.UNAVAILABLE, coordinator.start())
        assertNull(store.attempt)
    }

    @Test
    fun failedLookupAfterThePaymentKeepsTheAttemptPending() {
        sdk.lookupFails = true

        assertEquals(SupportResult.PENDING, coordinator.start())
        assertEquals("p1", store.attempt?.purchaseId)
        assertTrue(coordinator.hasPendingSupport())
    }

    @Test
    fun recoveryAfterProcessDeathChecksByPurchaseIdAndNeverBuys() {
        store.write(PayAttempt(SKU, "order-x", "p9", 1L))
        sdk.statuses["p9"] = status(PurchaseState.UNSETTLED, id = "p9")
        val restarted = newCoordinator()

        assertEquals(SupportResult.PENDING, restarted.reconcile())
        sdk.statuses["p9"] = status(PurchaseState.CONFIRMED, id = "p9")
        assertEquals(SupportResult.SUCCEEDED, restarted.reconcile())
        assertEquals(SupportResult.NONE, restarted.reconcile())
        assertEquals(0, sdk.purchases)
    }

    @Test
    fun recoveryWithoutPurchaseIdMatchesSkuAndOrderIdExactly() {
        store.write(PayAttempt(SKU, "order-x", null, 1L))
        sdk.list = { listOf(PurchaseSnapshot("p5", "order-x", "other_sku", PurchaseState.CONFIRMED)) }
        assertEquals(SupportResult.PENDING, coordinator.reconcile())

        sdk.list = {
            listOf(
                PurchaseSnapshot("p4", "order-y", SKU, PurchaseState.CONFIRMED),
                PurchaseSnapshot("p5", "order-x", SKU, PurchaseState.CONFIRMED),
            )
        }
        assertEquals(SupportResult.SUCCEEDED, coordinator.reconcile())
        assertEquals(0, sdk.purchases)
    }

    @Test
    fun emptyListOrNetworkErrorWithoutPurchaseIdStaysPending() {
        store.write(PayAttempt(SKU, "order-x", null, 1L))
        assertEquals(SupportResult.PENDING, coordinator.reconcile())

        sdk.lookupFails = true
        assertEquals(SupportResult.PENDING, coordinator.reconcile())
        assertTrue(coordinator.hasPendingSupport())
    }

    @Test
    fun mismatchedIdentifiersNeverProveAnOutcome() {
        rememberAttempt()
        sdk.statuses["p1"] = { PurchaseSnapshot("p1", "foreign", SKU, PurchaseState.CONFIRMED) }
        assertEquals(SupportResult.PENDING, coordinator.start())

        coordinator.dismiss()
        sdk.statuses["p1"] = status(PurchaseState.CONFIRMED)
        sdk.outcome = { PurchaseOutcome.Cancelled("p2") }
        assertEquals(SupportResult.PENDING, coordinator.start())
        assertEquals("p1", store.attempt?.purchaseId)
    }

    @Test
    fun unexpectedPurchaseFailureBeforeAnIdKeepsTheAttemptPending() {
        sdk.createdId = null
        sdk.beforeResult = { throw IllegalStateException("sdk crashed") }

        assertEquals(SupportResult.PENDING, coordinator.start())
        assertEquals("order-1", store.attempt?.orderId)
        assertTrue(coordinator.hasPendingSupport())
    }

    @Test
    fun unknownCallOutcomeKeepsTheAttempt() {
        sdk.outcome = { PurchaseOutcome.Unknown }

        assertEquals(SupportResult.PENDING, coordinator.start())
        assertTrue(coordinator.hasPendingSupport())
    }

    @Test
    fun dismissRemovesAnUnresolvedOrUnreadableAttemptAndAllowsANewStart() {
        store.write(PayAttempt(SKU, "order-x", null, 1L))
        store.unreadable = true
        assertTrue(coordinator.hasPendingSupport())
        assertEquals(SupportResult.PENDING, coordinator.reconcile())

        coordinator.dismiss()
        assertFalse(coordinator.hasPendingSupport())
        assertEquals(SupportResult.NONE, coordinator.reconcile())

        sdk.statuses["p1"] = status(PurchaseState.CONFIRMED)
        rememberAttempt()
        assertEquals(SupportResult.SUCCEEDED, coordinator.start())
    }

    @Test
    fun codecRoundTripsAndRejectsAnotherSchema() {
        val attempt = PayAttempt(SKU, "order-x", "p1", 42L)
        assertEquals(attempt, PayAttemptCodec.decode(PayAttemptCodec.encode(attempt)))

        val other = PayAttemptCodec.encode(attempt).toString(Charsets.UTF_8).replace("v=1", "v=2")
        try {
            PayAttemptCodec.decode(other.toByteArray())
            throw AssertionError("decoded another schema")
        } catch (_: UnreadableAttemptException) {
        }
        assertArrayEquals(
            PayAttemptCodec.encode(attempt.copy(purchaseId = null)),
            PayAttemptCodec.encode(attempt.copy(purchaseId = "bad\nid")),
        )
    }

    @Test
    fun bankCallbackIsAcceptedOnlyForAFreshAttempt() {
        val attempt = PayAttempt(SKU, "order-x", null, 10_000L)

        assertTrue(isCallbackWindowOpen(attempt, 10_000L + PAY_CALLBACK_WINDOW_MILLIS))
        assertFalse(isCallbackWindowOpen(attempt, 10_001L + PAY_CALLBACK_WINDOW_MILLIS))
        assertFalse(isCallbackWindowOpen(attempt, 9_999L))
    }
}
