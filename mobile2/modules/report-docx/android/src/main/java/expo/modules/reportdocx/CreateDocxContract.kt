package expo.modules.reportdocx

import android.app.Activity
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import expo.modules.kotlin.activityresult.AppContextActivityResultContract

internal class CreateDocxContract : AppContextActivityResultContract<String, CreateDocxResult> {
    override fun createIntent(context: Context, input: String): Intent {
        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = DOCX_MIME_TYPE
            putExtra(Intent.EXTRA_TITLE, input)
            putExtra(Intent.EXTRA_LOCAL_ONLY, true)
        }
        val activity = context.packageManager.queryIntentActivities(
            intent,
            PackageManager.MATCH_DEFAULT_ONLY or PackageManager.MATCH_SYSTEM_ONLY,
        ).firstOrNull { candidate ->
            val info = candidate.activityInfo
            info != null && info.exported && info.packageName != "android" &&
                info.applicationInfo.flags and ApplicationInfo.FLAG_SYSTEM != 0 &&
                (Build.VERSION.SDK_INT < 30 || !candidate.isCrossProfileIntentForwarderActivity)
        }?.activityInfo ?: throw SaveDocxException("unavailable")

        return intent.setComponent(ComponentName(activity.packageName, activity.name))
    }

    override fun parseResult(input: String, resultCode: Int, intent: Intent?): CreateDocxResult =
        when (resultCode) {
            Activity.RESULT_CANCELED -> CreateDocxResult.Cancelled
            Activity.RESULT_OK -> intent?.data?.let { CreateDocxResult.Selected(it) } ?: CreateDocxResult.Invalid
            else -> CreateDocxResult.Invalid
        }
}

internal sealed interface CreateDocxResult {
    data object Cancelled : CreateDocxResult
    data object Invalid : CreateDocxResult
    class Selected(val uri: Uri) : CreateDocxResult
}
