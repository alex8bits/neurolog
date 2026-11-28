package expo.modules.rustorepay

import java.io.IOException

/**
 * The single local support purchase attempt. It holds only what the
 * reconciliation needs: the SKU, our random order id and, once the SDK reports
 * it, the purchase id. No journal data, prices or SDK payloads.
 */
internal data class PayAttempt(
    val productId: String,
    val orderId: String,
    val purchaseId: String?,
    val createdAtMillis: Long,
)

/** Thrown when the stored attempt exists but cannot be parsed or has another schema. */
internal class UnreadableAttemptException : IOException("unreadable attempt")

/**
 * Persistence of [PayAttempt]. [read] returns null when there is no attempt
 * and throws [IOException] when one exists but is unreadable; [write] and
 * [clear] throw [IOException] when the disk refuses the change.
 */
internal interface PayAttemptStore {
    fun read(): PayAttempt?

    fun write(attempt: PayAttempt)

    fun clear()
}

internal const val PAY_ATTEMPT_SCHEMA_VERSION = 1

/** How long after the start a bank callback may still continue the attempt. */
internal const val PAY_CALLBACK_WINDOW_MILLIS = 60L * 60L * 1000L

/** Bank callbacks are honoured only for a fresh attempt (clock moved back: not fresh). */
internal fun isCallbackWindowOpen(attempt: PayAttempt, nowMillis: Long): Boolean {
    val age = nowMillis - attempt.createdAtMillis
    return age in 0..PAY_CALLBACK_WINDOW_MILLIS
}

/**
 * Line-based `key=value` codec, free of Android types so it is unit-tested.
 * Values never contain line breaks: the SKU is checked by Gradle, the order id
 * is a UUID, and a purchase id with a line break is not persisted.
 */
internal object PayAttemptCodec {
    private const val VERSION = "v"
    private const val PRODUCT = "sku"
    private const val ORDER = "order"
    private const val PURCHASE = "purchase"
    private const val CREATED = "created"

    fun isStorable(value: String): Boolean =
        value.isNotEmpty() && value.none { it == '\n' || it == '\r' || it == '=' }

    fun encode(attempt: PayAttempt): ByteArray {
        val lines = mutableListOf(
            "$VERSION=$PAY_ATTEMPT_SCHEMA_VERSION",
            "$PRODUCT=${attempt.productId}",
            "$ORDER=${attempt.orderId}",
            "$CREATED=${attempt.createdAtMillis}",
        )
        attempt.purchaseId?.takeIf(::isStorable)?.let { lines += "$PURCHASE=$it" }
        return lines.joinToString("\n", postfix = "\n").toByteArray(Charsets.UTF_8)
    }

    fun decode(bytes: ByteArray): PayAttempt {
        val fields = bytes.toString(Charsets.UTF_8)
            .lineSequence()
            .filter { it.isNotEmpty() }
            .associate { line ->
                val separator = line.indexOf('=')
                if (separator <= 0) throw UnreadableAttemptException()
                line.substring(0, separator) to line.substring(separator + 1)
            }

        if (fields[VERSION] != PAY_ATTEMPT_SCHEMA_VERSION.toString()) {
            throw UnreadableAttemptException()
        }

        val productId = fields[PRODUCT]?.takeIf(::isStorable) ?: throw UnreadableAttemptException()
        val orderId = fields[ORDER]?.takeIf(::isStorable) ?: throw UnreadableAttemptException()
        val createdAt = fields[CREATED]?.toLongOrNull() ?: throw UnreadableAttemptException()

        return PayAttempt(
            productId = productId,
            orderId = orderId,
            purchaseId = fields[PURCHASE]?.takeIf(::isStorable),
            createdAtMillis = createdAt,
        )
    }
}
