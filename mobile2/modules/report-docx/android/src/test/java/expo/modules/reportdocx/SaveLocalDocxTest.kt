package expo.modules.reportdocx

import java.io.ByteArrayOutputStream
import java.io.File
import java.io.IOException
import java.util.zip.ZipInputStream
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class SaveLocalDocxTest {
    @get:Rule val cache = TemporaryFolder()

    @Test
    fun cancellationRemovesPreparedCopyAndOrphansWithoutRemovingOtherCacheFiles() {
        val orphan = cache.newFile("report-docx-previous.docx")
        val unrelated = cache.newFile("different.docx")
        val unrelatedDirectory = cache.newFolder("report-docx-directory.docx")
        lateinit var temporary: File

        val result = runBlocking {
            saveLocalDocx(cache.root, emptyList()) {
                assertFalse(orphan.exists())
                temporary = cache.root.listFiles()!!.single { it.isFile && it != unrelated }
                assertTrue(temporary.length() > 0)
                null
            }
        }

        assertEquals(mapOf("status" to "cancelled"), result)
        assertFalse(temporary.exists())
        assertTrue(unrelated.exists())
        assertTrue(unrelatedDirectory.isDirectory)
    }

    @Test
    fun startupCleanupRemovesCopyFromInterruptedExport() {
        val orphan = cache.newFile("report-docx-previous.docx")
        runBlocking { cleanOrphanedReports(cache.root) }
        assertFalse(orphan.exists())
    }

    @Test
    fun successReturnsActualNameAfterClosingAndRemovesCacheCopy() {
        val destination = TestDestination()

        val result = runBlocking { saveLocalDocx(cache.root, emptyList()) { destination } }

        assertEquals(mapOf("status" to "saved", "displayName" to "Report (1).docx"), result)
        assertTrue(destination.closed)
        assertFalse(destination.deleted)
        assertTrue(cache.root.list()!!.isEmpty())
        ZipInputStream(destination.bytes.toByteArray().inputStream()).use {
            assertEquals("[Content_Types].xml", it.nextEntry.name)
        }
    }

    @Test
    fun rejectedMetadataNeverOpensStreamAndAttemptsToRemoveCreatedDocument() {
        for (destination in listOf(TestDestination(name = "Report.txt"), TestDestination(type = "text/plain"))) {
            assertSaveError("destination_rejected") {
                saveLocalDocx(cache.root, emptyList()) { destination }
            }
            assertFalse(destination.opened)
            assertTrue(destination.deleted)
            assertTrue(cache.root.list()!!.isEmpty())
        }
    }

    @Test
    fun existingFileSelectedForReplacementIsPreserved() {
        val original = byteArrayOf(1, 2, 3)
        val destination = TestDestination(initialBytes = original)

        assertSaveError("destination_rejected") { saveLocalDocx(cache.root, emptyList()) { destination } }

        assertFalse(destination.opened)
        assertFalse(destination.deleted)
        assertArrayEquals(original, destination.bytes.toByteArray())
        assertTrue(cache.root.list()!!.isEmpty())
    }

    @Test
    fun closeFailureAttemptsToRemovePartialDocumentAndRemovesCacheCopy() {
        val destination = TestDestination(failOnClose = true)

        assertSaveError("write_failed") { saveLocalDocx(cache.root, emptyList()) { destination } }

        assertTrue(destination.opened)
        assertTrue(destination.closed)
        assertTrue(destination.deleted)
        assertTrue(cache.root.list()!!.isEmpty())
    }

    @Test
    fun generationFailureRemovesCacheCopyWithoutOpeningPicker() {
        val unreadableParagraphs = object : AbstractList<DocxParagraph>() {
            override val size: Int = 1
            override fun get(index: Int): DocxParagraph = throw IllegalStateException("Test generation failure")
        }

        assertSaveError("generation_failed") {
            saveLocalDocx(cache.root, unreadableParagraphs) { error("Picker was called") }
        }

        assertTrue(cache.root.list()!!.isEmpty())
    }

    @Test
    fun unavailablePickerRemovesCacheCopy() {
        assertSaveError("unavailable") {
            saveLocalDocx(cache.root, emptyList()) { throw SaveDocxException("unavailable") }
        }
        assertTrue(cache.root.list()!!.isEmpty())
    }

    private fun assertSaveError(code: String, save: suspend () -> Map<String, String>) {
        assertEquals(code, assertThrows(SaveDocxException::class.java) { runBlocking { save() } }.code)
    }

    private class TestDestination(
        private val name: String = "Report (1).docx",
        private val type: String = DOCX_MIME_TYPE,
        private val failOnClose: Boolean = false,
        initialBytes: ByteArray = byteArrayOf(),
    ) : DocxDestination {
        var opened = false
        var closed = false
        var deleted = false
        val bytes = object : ByteArrayOutputStream() {
            override fun close() {
                closed = true
                if (failOnClose) throw IOException("Test close failure")
            }
        }.apply { write(initialBytes) }

        override fun size() = bytes.size().toLong()
        override fun displayName() = name
        override fun mimeType() = type

        override fun openOutputStream(): ByteArrayOutputStream {
            opened = true
            return bytes
        }

        override fun delete() {
            deleted = true
        }
    }
}
