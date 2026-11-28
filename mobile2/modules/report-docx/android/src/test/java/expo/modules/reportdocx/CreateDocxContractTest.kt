package expo.modules.reportdocx

import android.app.Activity
import android.content.ComponentName
import android.content.ContentResolver
import android.content.ContextWrapper
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ActivityInfo
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.content.pm.ProviderInfo
import android.content.pm.ResolveInfo
import android.net.Uri
import android.provider.DocumentsContract
import org.junit.Assert.assertEquals
import org.junit.Assert.assertSame
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(manifest = Config.NONE, sdk = [28])
class CreateDocxContractTest {
    private val context = RuntimeEnvironment.getApplication()
    private val contract = CreateDocxContract()
    private val matchingIntent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
        addCategory(Intent.CATEGORY_OPENABLE)
        type = DOCX_MIME_TYPE
    }

    @Test
    fun pickerTargetsSystemHandlerAndRequestsLocalOpenableDocx() {
        addHandler("example.picker", "ExternalPicker", 0)
        addHandler("android", "ForwardIntentToParent", ApplicationInfo.FLAG_SYSTEM)
        addHandler("com.android.documentsui", "Picker", ApplicationInfo.FLAG_SYSTEM)

        val intent = contract.createIntent(context, "Report.docx")

        assertEquals(ComponentName("com.android.documentsui", "Picker"), intent.component)
        assertEquals(Intent.ACTION_CREATE_DOCUMENT, intent.action)
        assertEquals(setOf(Intent.CATEGORY_OPENABLE), intent.categories)
        assertEquals(DOCX_MIME_TYPE, intent.type)
        assertEquals("Report.docx", intent.getStringExtra(Intent.EXTRA_TITLE))
        assertTrue(intent.getBooleanExtra(Intent.EXTRA_LOCAL_ONLY, false))
        assertEquals(0, intent.flags)
    }

    @Test
    fun noSystemHandlerProducesUnavailable() {
        addHandler("example.picker", "ExternalPicker", 0)
        addHandler("android", "ForwardIntentToParent", ApplicationInfo.FLAG_SYSTEM)

        val error = assertThrows(SaveDocxException::class.java) { contract.createIntent(context, "Report.docx") }
        assertEquals("unavailable", error.code)
    }

    @Test
    fun cancelledAndMalformedResultsAreDistinct() {
        assertSame(CreateDocxResult.Cancelled, contract.parseResult("Report.docx", Activity.RESULT_CANCELED, null))
        assertSame(CreateDocxResult.Invalid, contract.parseResult("Report.docx", Activity.RESULT_OK, null))
        assertSame(CreateDocxResult.Invalid, contract.parseResult("Report.docx", Activity.RESULT_OK, Intent()))
    }

    @Test
    fun crossProfileAndExternalProviderUrisAreRejectedBeforeResolverAccess() {
        val contextWithoutResolver = object : ContextWrapper(context) {
            override fun getContentResolver(): ContentResolver = error("Rejected URI reached resolver")
        }
        for (url in listOf(
            "content://10@com.android.externalstorage.documents/document/primary%3AReport.docx",
            "content://10%40com.android.externalstorage.documents/document/primary%3AReport.docx",
            "content://example.cloud.documents/document/Report.docx",
            "file://com.android.externalstorage.documents/document/primary%3AReport.docx",
        )) {
            val selected = contract.parseResult(
                "Report.docx", Activity.RESULT_OK, Intent().setData(Uri.parse(url)),
            ) as CreateDocxResult.Selected
            val error = assertThrows(SaveDocxException::class.java) {
                findLocalDocxDestination(contextWithoutResolver, selected.uri)
            }
            assertEquals("destination_rejected", error.code)
        }
    }

    @Test
    fun localDocumentWithoutAWriteGrantIsRejectedBeforeResolverAccess() {
        val provider = ProviderInfo().apply {
            packageName = "com.android.externalstorage"
            name = "ExternalStorageProvider"
            authority = "com.android.externalstorage.documents"
            exported = true
            applicationInfo = ApplicationInfo().apply {
                packageName = "com.android.externalstorage"
                flags = ApplicationInfo.FLAG_SYSTEM
            }
        }
        shadowOf(context.packageManager).apply {
            addOrUpdateProvider(provider)
            addIntentFilterForProvider(
                ComponentName(provider.packageName, provider.name),
                IntentFilter(DocumentsContract.PROVIDER_INTERFACE),
            )
        }
        var grantChecked = false
        val denied = object : ContextWrapper(context) {
            override fun checkUriPermission(uri: Uri, pid: Int, uid: Int, modeFlags: Int): Int {
                assertEquals(Intent.FLAG_GRANT_WRITE_URI_PERMISSION, modeFlags)
                grantChecked = true
                return PackageManager.PERMISSION_DENIED
            }

            override fun getContentResolver(): ContentResolver = error("Rejected URI reached resolver")
        }

        val uri = Uri.parse("content://com.android.externalstorage.documents/document/primary%3AReport.docx")
        val error = assertThrows(SaveDocxException::class.java) { findLocalDocxDestination(denied, uri) }
        assertEquals("destination_rejected", error.code)
        assertTrue(grantChecked)
    }

    private fun addHandler(packageName: String, className: String, flags: Int) {
        val info = ResolveInfo().apply {
            isDefault = true
            activityInfo = ActivityInfo().apply {
                this.packageName = packageName
                name = className
                exported = true
                applicationInfo = ApplicationInfo().apply {
                    this.packageName = packageName
                    this.flags = flags
                }
            }
        }
        shadowOf(context.packageManager).addResolveInfoForIntent(matchingIntent, info)
    }
}
