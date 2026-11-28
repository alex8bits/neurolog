package expo.modules.reportdocx

import expo.modules.kotlin.activityresult.AppContextActivityResultLauncher
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.launch
import kotlinx.coroutines.supervisorScope
import kotlinx.coroutines.withContext

class ReportDocxModule : Module() {
    override fun definition() = ModuleDefinition {
        Name("ReportDocx")

        var documentLauncher: AppContextActivityResultLauncher<String, CreateDocxResult>? = null
        var pendingSelection: Deferred<CreateDocxResult>? = null
        RegisterActivityContracts {
            documentLauncher = registerForActivityResult(CreateDocxContract())
        }

        OnActivityDestroys {
            documentLauncher = null
            pendingSelection?.cancel(PickerActivityDestroyed())
        }

        OnCreate {
            val context = appContext.reactContext ?: return@OnCreate
            appContext.backgroundCoroutineScope.launch {
                cleanOrphanedReports(context.cacheDir)
            }
        }

        AsyncFunction("saveDocx") Coroutine { payload: NativeDocxPayload ->
            val context = appContext.reactContext ?: throw SaveDocxException("unavailable")
            withContext(Dispatchers.IO) {
                saveLocalDocx(context.cacheDir, payload.paragraphs.map { it.toDocxParagraph() }) {
                    val result = withContext(Dispatchers.Main) {
                        val activity = appContext.currentActivity
                        if (activity == null || activity.isFinishing || activity.isDestroyed) {
                            throw SaveDocxException("unavailable")
                        }
                        val launcher = documentLauncher ?: throw SaveDocxException("unavailable")
                        supervisorScope {
                            val selection = async(start = CoroutineStart.LAZY) {
                                launcher.launch(payload.suggestedName)
                            }
                            pendingSelection = selection
                            try {
                                selection.await()
                            } catch (_: PickerActivityDestroyed) {
                                throw SaveDocxException("unavailable")
                            } catch (error: CancellationException) {
                                throw error
                            } catch (_: Exception) {
                                throw SaveDocxException("unavailable")
                            } finally {
                                pendingSelection = null
                            }
                        }
                    }
                    when (result) {
                        CreateDocxResult.Cancelled -> null
                        CreateDocxResult.Invalid -> throw SaveDocxException("destination_rejected")
                        is CreateDocxResult.Selected -> findLocalDocxDestination(context, result.uri)
                    }
                }
            }
        }
    }
}

private class PickerActivityDestroyed : CancellationException()

internal class NativeDocxPayload : Record {
    @Field var suggestedName: String = ""
    @Field var paragraphs: List<NativeDocxParagraph> = emptyList()
}

internal class NativeDocxParagraph : Record {
    @Field var kind: String = ""
    @Field var text: String = ""

    fun toDocxParagraph(): DocxParagraph {
        val paragraphKind = when (kind) {
            "heading" -> DocxParagraphKind.HEADING
            "day" -> DocxParagraphKind.DAY
            "body" -> DocxParagraphKind.BODY
            else -> throw SaveDocxException("generation_failed")
        }
        return DocxParagraph(paragraphKind, text)
    }
}
