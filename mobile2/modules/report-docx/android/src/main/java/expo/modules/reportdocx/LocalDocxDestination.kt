package expo.modules.reportdocx

import android.content.ContentResolver
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Process
import android.provider.DocumentsContract
import android.provider.OpenableColumns
import kotlinx.coroutines.CancellationException

private val localAuthorities = setOf(
    "com.android.externalstorage.documents",
    "com.android.providers.downloads.documents",
)

internal fun findLocalDocxDestination(context: Context, uri: Uri): DocxDestination {
    // Match the encoded authority to reject user-qualified and otherwise rewritten authorities.
    val authority = uri.encodedAuthority
    if (uri.scheme != ContentResolver.SCHEME_CONTENT || authority == null || authority !in localAuthorities) {
        throw SaveDocxException("destination_rejected")
    }

    val trusted = try {
        val provider = context.packageManager.resolveContentProvider(authority, PackageManager.MATCH_SYSTEM_ONLY)
        provider != null &&
            provider.applicationInfo.flags and ApplicationInfo.FLAG_SYSTEM != 0 &&
            DocumentsContract.isDocumentUri(context, uri) &&
            context.checkUriPermission(
                uri, Process.myPid(), Process.myUid(), Intent.FLAG_GRANT_WRITE_URI_PERMISSION,
            ) == PackageManager.PERMISSION_GRANTED
    } catch (error: CancellationException) {
        throw error
    } catch (_: Exception) {
        false
    }
    if (!trusted) throw SaveDocxException("destination_rejected")

    return LocalDocxDestination(context.contentResolver, uri)
}

private class LocalDocxDestination(
    private val resolver: ContentResolver,
    private val uri: Uri,
) : DocxDestination {
    override fun size(): Long? = resolver.openFileDescriptor(uri, "r")?.use { it.statSize }

    override fun displayName(): String? =
        resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
            if (cursor.moveToFirst()) cursor.getString(0) else null
        }

    override fun mimeType(): String? = resolver.getType(uri)

    override fun openOutputStream() = resolver.openOutputStream(uri, "wt")

    override fun delete() {
        DocumentsContract.deleteDocument(resolver, uri)
    }
}
