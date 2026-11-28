package expo.modules.reportdocx

import java.io.FilterOutputStream
import java.io.OutputStream
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream
import javax.xml.XMLConstants
import org.xmlpull.v1.XmlPullParserFactory
import org.xmlpull.v1.XmlSerializer

private const val CONTENT_TYPES_NS = "http://schemas.openxmlformats.org/package/2006/content-types"
private const val RELATIONSHIPS_NS = "http://schemas.openxmlformats.org/package/2006/relationships"
private const val DOCUMENT_RELATIONSHIP =
    "http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument"
private const val WORD_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
private const val DOCUMENT_PATH = "word/document.xml"
private const val UTF_8 = "UTF-8"

internal enum class DocxParagraphKind { HEADING, DAY, BODY }

internal data class DocxParagraph(val kind: DocxParagraphKind, val text: String)

/** Writes and closes the ZIP. Takes ownership of [output] and closes it even if writing fails. */
internal fun writeDocx(paragraphs: List<DocxParagraph>, output: OutputStream) {
    output.use { destination ->
        // Keep destination cleanup independent of errors while finalizing the ZIP.
        val zipDestination = object : FilterOutputStream(destination) {
            override fun write(bytes: ByteArray, offset: Int, length: Int) =
                destination.write(bytes, offset, length)

            override fun close() = Unit
        }
        ZipOutputStream(zipDestination).use { zip ->
            zip.writeXmlPart("[Content_Types].xml") {
                setPrefix("", CONTENT_TYPES_NS)
                startTag(CONTENT_TYPES_NS, "Types")
                startTag(CONTENT_TYPES_NS, "Default")
                    .attribute(null, "Extension", "rels")
                    .attribute(null, "ContentType", "application/vnd.openxmlformats-package.relationships+xml")
                    .endTag(CONTENT_TYPES_NS, "Default")
                startTag(CONTENT_TYPES_NS, "Override")
                    .attribute(null, "PartName", "/$DOCUMENT_PATH")
                    .attribute(null, "ContentType", "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml")
                    .endTag(CONTENT_TYPES_NS, "Override")
                endTag(CONTENT_TYPES_NS, "Types")
            }
            zip.writeXmlPart("_rels/.rels") {
                setPrefix("", RELATIONSHIPS_NS)
                startTag(RELATIONSHIPS_NS, "Relationships")
                startTag(RELATIONSHIPS_NS, "Relationship")
                    .attribute(null, "Id", "rId1")
                    .attribute(null, "Type", DOCUMENT_RELATIONSHIP)
                    .attribute(null, "Target", DOCUMENT_PATH)
                    .endTag(RELATIONSHIPS_NS, "Relationship")
                endTag(RELATIONSHIPS_NS, "Relationships")
            }
            zip.writeXmlPart(DOCUMENT_PATH) {
                setPrefix("w", WORD_NS)
                wordElement("document") {
                    wordElement("body") {
                        paragraphs.forEach { writeParagraph(it) }
                    }
                }
            }
        }
    }
}

private fun ZipOutputStream.writeXmlPart(name: String, write: XmlSerializer.() -> Unit) {
    putNextEntry(ZipEntry(name))
    val serializer = XmlPullParserFactory.newInstance().newSerializer()
    serializer.setOutput(this, UTF_8)
    serializer.startDocument(UTF_8, true)
    serializer.write()
    serializer.endDocument()
    closeEntry()
}

private fun XmlSerializer.writeParagraph(paragraph: DocxParagraph) = wordElement("p") {
    val kind = paragraph.kind
    if (kind != DocxParagraphKind.BODY) {
        wordElement("pPr") {
            wordElement("keepNext")
            wordElement("spacing") {
                if (kind == DocxParagraphKind.DAY) {
                    attribute(WORD_NS, "before", "200")
                } else {
                    attribute(WORD_NS, "after", "160")
                }
            }
        }
    }
    wordElement("r") {
        if (kind != DocxParagraphKind.BODY) {
            wordElement("rPr") {
                wordElement("b")
                wordElement("sz") {
                    attribute(WORD_NS, "val", if (kind == DocxParagraphKind.HEADING) "32" else "24")
                }
            }
        }
        paragraph.text.replace("\r\n", "\n").replace('\r', '\n').split('\n')
            .forEachIndexed { index, line ->
                if (index > 0) wordElement("br")
                if (line.isNotEmpty()) {
                    wordElement("t") {
                        attribute(XMLConstants.XML_NS_URI, "space", "preserve")
                        text(line.sanitizeXmlText())
                    }
                }
            }
    }
}

private inline fun XmlSerializer.wordElement(name: String, content: XmlSerializer.() -> Unit = {}) {
    startTag(WORD_NS, name)
    content()
    endTag(WORD_NS, name)
}

private fun String.sanitizeXmlText(): String = buildString(length) {
    var index = 0
    while (index < this@sanitizeXmlText.length) {
        val codePoint = this@sanitizeXmlText.codePointAt(index)
        when (codePoint) {
            0x9, in 0x20..0xD7FF, in 0xE000..0xFFFD, in 0x10000..0x10FFFF -> appendCodePoint(codePoint)
            else -> append('\uFFFD')
        }
        index += Character.charCount(codePoint)
    }
}
