package expo.modules.reportdocx

import java.io.IOException
import java.io.OutputStream
import java.util.zip.ZipFile
import javax.xml.XMLConstants
import javax.xml.parsers.DocumentBuilderFactory
import org.junit.Assert.assertEquals
import org.junit.Assert.assertSame
import org.junit.Assert.assertThrows
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.w3c.dom.Element

private const val CONTENT_TYPES_NS = "http://schemas.openxmlformats.org/package/2006/content-types"
private const val RELATIONSHIPS_NS = "http://schemas.openxmlformats.org/package/2006/relationships"
private const val WORD_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"

class DocxWriterTest {
    @get:Rule
    val temporaryFolder = TemporaryFolder()

    @Test
    fun writesDocxPartsAndPreservesParagraphFormatting() {
        val file = temporaryFolder.newFile("report.docx")
        writeDocx(
            listOf(
                DocxParagraph(DocxParagraphKind.HEADING, "Отчёт о приступах"),
                DocxParagraph(DocxParagraphKind.BODY, "Приступов: 2"),
                DocxParagraph(DocxParagraphKind.DAY, "28.11.2026"),
                DocxParagraph(DocxParagraphKind.BODY, "09:00 0"),
                DocxParagraph(DocxParagraphKind.DAY, "27.11.2026"),
                DocxParagraph(DocxParagraphKind.BODY, "07:00")
            ),
            file.outputStream()
        )

        ZipFile(file).use { zip ->
            assertEquals(
                setOf("[Content_Types].xml", "_rels/.rels", "word/document.xml"),
                zip.entries().asSequence().map { it.name }.toSet()
            )
            val types = zip.xmlRoot("[Content_Types].xml")
            assertEquals(CONTENT_TYPES_NS, types.namespaceURI)
            assertEquals("Types", types.localName)
            val defaultType = types.children().single { it.localName == "Default" }
            assertEquals("rels", defaultType.getAttribute("Extension"))
            assertEquals("application/vnd.openxmlformats-package.relationships+xml", defaultType.getAttribute("ContentType"))
            val documentType = types.children().single { it.localName == "Override" }
            assertEquals("/word/document.xml", documentType.getAttribute("PartName"))
            assertEquals(
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml",
                documentType.getAttribute("ContentType")
            )

            val relationships = zip.xmlRoot("_rels/.rels")
            assertEquals(RELATIONSHIPS_NS, relationships.namespaceURI)
            assertEquals("Relationships", relationships.localName)
            val relationship = relationships.children().single()
            assertEquals(RELATIONSHIPS_NS, relationship.namespaceURI)
            assertEquals("Relationship", relationship.localName)
            assertEquals("rId1", relationship.getAttribute("Id"))
            assertEquals(
                "http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument",
                relationship.getAttribute("Type")
            )
            assertEquals("word/document.xml", relationship.getAttribute("Target"))

            val paragraphs = zip.documentParagraphs()
            assertEquals(
                listOf("Отчёт о приступах", "Приступов: 2", "28.11.2026", "09:00 0", "27.11.2026", "07:00"),
                paragraphs.map { it.descendants("t").single().textContent }
            )
            assertEquals("32", paragraphs[0].descendants("sz").single().getAttributeNS(WORD_NS, "val"))
            assertEquals(1, paragraphs[0].descendants("b").size)
            for (day in listOf(paragraphs[2], paragraphs[4])) {
                assertEquals(1, day.descendants("b").size)
                assertEquals("200", day.descendants("spacing").single().getAttributeNS(WORD_NS, "before"))
            }
            assertEquals(emptyList<Element>(), paragraphs[3].descendants("b"))
        }
    }

    @Test
    fun preservesTextWithXmlCharactersAndNormalizesBreaksAndInvalidCodePoints() {
        val file = temporaryFolder.newFile("text.docx")
        val line = "  Кириллица & < > \" ' \t 😀  "
        val invalid = "\u0000\u000B\u001F\uFFFE\uFFFF\uDC00\uD800"
        val valid = "\uD7FF\uE000\uFFFD"
        val paragraph = DocxParagraph(DocxParagraphKind.BODY, "\r\n$line\r0\n\n$invalid$valid\r")
        writeDocx(listOf(paragraph), file.outputStream())

        ZipFile(file).use { zip ->
            val run = zip.documentParagraphs().single().descendants("r").single()
            val elements = run.children()
            assertEquals(listOf("br", "t", "br", "t", "br", "br", "t", "br"), elements.map { it.localName })
            val texts = elements.filter { it.localName == "t" }
            assertEquals(listOf(line, "0", "\uFFFD".repeat(7) + valid), texts.map { it.textContent })
            assertEquals(setOf("preserve"), texts.map { it.getAttributeNS(XMLConstants.XML_NS_URI, "space") }.toSet())
        }
    }

    @Test
    fun propagatesWriteFailureAndStillClosesTheDestination() {
        val failure = IOException("Write failed")
        var closeCalls = 0
        val output = object : OutputStream() {
            override fun write(value: Int) = throw failure
            override fun close() {
                closeCalls++
            }
        }

        assertSame(failure, assertThrows(IOException::class.java) { writeDocx(emptyList(), output) })
        assertEquals(1, closeCalls)
    }

    @Test
    fun propagatesDestinationCloseFailure() {
        val failure = IOException("Close failed")
        val output = object : OutputStream() {
            override fun write(value: Int) = Unit
            override fun close() = throw failure
        }

        assertSame(failure, assertThrows(IOException::class.java) { writeDocx(emptyList(), output) })
    }
}

private fun ZipFile.xmlRoot(name: String): Element {
    val factory = DocumentBuilderFactory.newInstance().apply { isNamespaceAware = true }
    return getInputStream(getEntry(name)).use { factory.newDocumentBuilder().parse(it).documentElement }
}

private fun ZipFile.documentParagraphs(): List<Element> {
    val document = xmlRoot("word/document.xml")
    assertEquals(WORD_NS, document.namespaceURI)
    assertEquals("document", document.localName)
    val body = document.children().single()
    assertEquals(WORD_NS, body.namespaceURI)
    assertEquals("body", body.localName)
    return body.descendants("p")
}

private fun Element.children(): List<Element> = (0 until childNodes.length).mapNotNull { childNodes.item(it) as? Element }

private fun Element.descendants(name: String): List<Element> {
    val nodes = getElementsByTagNameNS(WORD_NS, name)
    return (0 until nodes.length).map { nodes.item(it) as Element }
}
