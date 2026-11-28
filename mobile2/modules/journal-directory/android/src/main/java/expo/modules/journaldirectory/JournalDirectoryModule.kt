package expo.modules.journaldirectory

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

class JournalDirectoryModule : Module() {
    override fun definition() = ModuleDefinition {
        Name("JournalDirectory")

        AsyncFunction("getJournalDirectory") {
            val context = checkNotNull(appContext.reactContext) { "Journal context unavailable" }
            val base = checkNotNull(context.noBackupFilesDir) { "No-backup directory unavailable" }
            val directory = File(base, "journal")
            if (!directory.isDirectory) {
                directory.mkdirs()
            }
            check(directory.isDirectory) { "Journal directory unavailable" }
            directory.absolutePath
        }
    }
}
