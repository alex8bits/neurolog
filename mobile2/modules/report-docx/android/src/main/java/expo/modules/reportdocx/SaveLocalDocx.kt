package expo.modules.reportdocx

import expo.modules.kotlin.exception.CodedException
import java.io.File
import java.io.OutputStream
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

internal const val DOCX_MIME_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
private const val CACHE_PREFIX = "report-docx-"
private const val DOCX_SUFFIX = ".docx"
private val exportMutex = Mutex()

internal class SaveDocxException(code: String) : CodedException(code, code, null)

internal interface DocxDestination {
    fun size(): Long?
    fun displayName(): String?
    fun mimeType(): String?
    fun openOutputStream(): OutputStream?
    fun delete()
}

internal suspend fun cleanOrphanedReports(cacheDir: File) {
    exportMutex.withLock { deleteCachedReports(cacheDir) }
}

internal suspend fun saveLocalDocx(
    cacheDir: File,
    paragraphs: List<DocxParagraph>,
    chooseDestination: suspend () -> DocxDestination?,
): Map<String, String> = exportMutex.withLock {
    deleteCachedReports(cacheDir)
    val temporary = try {
        File.createTempFile(CACHE_PREFIX, DOCX_SUFFIX, cacheDir)
    } catch (_: Exception) {
        throw SaveDocxException("generation_failed")
    }
    try {
        try {
            writeDocx(paragraphs, temporary.outputStream())
        } catch (_: Exception) {
            throw SaveDocxException("generation_failed")
        }

        val destination = chooseDestination() ?: return@withLock mapOf("status" to "cancelled")
        // A confirmed replacement can return an existing file through the same result contract.
        val size = try {
            destination.size()
        } catch (error: CancellationException) {
            throw error
        } catch (_: Exception) {
            null
        }
        if (size != 0L) throw SaveDocxException("destination_rejected")

        var saved = false
        try {
            val name = destination.displayName()
            if (name.isNullOrBlank() || !name.endsWith(DOCX_SUFFIX, ignoreCase = true) ||
                destination.mimeType() != DOCX_MIME_TYPE
            ) {
                throw SaveDocxException("destination_rejected")
            }
            temporary.inputStream().use { input ->
                val output = destination.openOutputStream() ?: throw SaveDocxException("write_failed")
                output.use { input.copyTo(it) }
            }
            saved = true
            mapOf("status" to "saved", "displayName" to name)
        } catch (error: SaveDocxException) {
            throw error
        } catch (error: CancellationException) {
            throw error
        } catch (_: Exception) {
            throw SaveDocxException("write_failed")
        } finally {
            if (!saved) runCatching { destination.delete() }
        }
    } finally {
        temporary.delete()
    }
}

private fun deleteCachedReports(cacheDir: File) {
    cacheDir.listFiles { file ->
        file.isFile && file.name.startsWith(CACHE_PREFIX) && file.name.endsWith(DOCX_SUFFIX)
    }?.forEach { it.delete() }
}
