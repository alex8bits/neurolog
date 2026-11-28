package expo.modules.rustorepay

/**
 * Build-time payment configuration from app.json (plugins/withRuStorePay.cjs).
 * The bridge never accepts a SKU from JS: purchases always use [PRODUCT_ID].
 */
object RuStorePayConfig {
    const val PRODUCT_ID: String = BuildConfig.RUSTORE_PRODUCT_ID
    const val PAY_SCHEME: String = BuildConfig.RUSTORE_PAY_SCHEME
}
