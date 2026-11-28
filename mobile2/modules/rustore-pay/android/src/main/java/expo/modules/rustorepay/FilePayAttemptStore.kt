package expo.modules.rustorepay

import android.content.Context
import android.util.AtomicFile
import java.io.File
import java.io.FileNotFoundException
import java.io.IOException

/**
 * [PayAttemptStore] on an [AtomicFile] in `noBackupFilesDir/rustore-pay/attempt`.
 * The directory is excluded from backup and device transfer and is independent
 * from the journal SQLite database and DOCX files.
 */
internal class FilePayAttemptStore(private val file: File) : PayAttemptStore {
    private val atomicFile = AtomicFile(file)

    override fun read(): PayAttempt? {
        val bytes = try {
            atomicFile.readFully()
        } catch (_: FileNotFoundException) {
            return null
        }
        return PayAttemptCodec.decode(bytes)
    }

    override fun write(attempt: PayAttempt) {
        val parent = file.parentFile
        if (parent != null && !parent.isDirectory && !parent.mkdirs()) {
            throw IOException("attempt directory unavailable")
        }

        val stream = atomicFile.startWrite()
        try {
            stream.write(PayAttemptCodec.encode(attempt))
            atomicFile.finishWrite(stream)
        } catch (error: IOException) {
            atomicFile.failWrite(stream)
            throw error
        } catch (error: RuntimeException) {
            atomicFile.failWrite(stream)
            throw IOException("attempt write failed", error)
        }
    }

    override fun clear() {
        atomicFile.delete()
        if (file.exists()) {
            throw IOException("attempt delete failed")
        }
    }

    companion object {
        fun forContext(context: Context): FilePayAttemptStore =
            FilePayAttemptStore(File(File(context.noBackupFilesDir, "rustore-pay"), "attempt"))
    }
}

/**
 * Real gate for [PayReturnActivity]: reads the attempt file by itself, so it
 * works on a cold start before the JS module is loaded. Only a readable attempt
 * younger than [PAY_CALLBACK_WINDOW_MILLIS] lets the callback reach the SDK.
 */
internal object StoredPayAttemptGate : PayAttemptGate {
    override fun hasActiveAttempt(context: Context): Boolean = try {
        val attempt = FilePayAttemptStore.forContext(context).read()
        attempt != null && isCallbackWindowOpen(attempt, System.currentTimeMillis())
    } catch (_: Exception) {
        false
    }
}
