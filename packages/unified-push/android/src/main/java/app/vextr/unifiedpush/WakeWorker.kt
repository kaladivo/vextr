package app.vextr.unifiedpush

import android.content.Context
import android.os.Build
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.OutOfQuotaPolicy
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import expo.modules.backgroundtask.BackgroundTaskConsumer
import expo.modules.interfaces.taskManager.TaskServiceProviderHelper
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeoutOrNull
import kotlin.coroutines.resume

private const val LONGEST_RUN = 90_000L

/** Runs the task of expo-background-task now. A push alone gives the app only a few seconds. */
class WakeWorker(context: Context, parameters: WorkerParameters) : CoroutineWorker(context, parameters) {
  override suspend fun doWork(): Result {
    val store = WakeStore(applicationContext)
    do {
      isDue = false
      // Without a channel the app would take this for a periodic run and send everything, at a moment that somebody else chose.
      if (store.woken.isEmpty()) break
      val task = TaskServiceProviderHelper.getTaskServiceImpl(applicationContext)
        ?.getTaskConsumers(applicationContext.packageName)
        ?.filterIsInstance<BackgroundTaskConsumer>()
        ?.firstOrNull() ?: break
      withTimeoutOrNull(LONGEST_RUN) {
        suspendCancellableCoroutine { run -> task.executeTask { if (run.isActive) run.resume(Unit) } }
      }
    } while (isDue)
    return Result.success()
  }

  companion object {
    /** Something arrived during the run, which may have looked too early for it. */
    @Volatile
    private var isDue = false

    fun onPush(context: Context, channel: String) {
      WakeStore(context).lastWake = System.currentTimeMillis() / 1000
      wake(context, channel)
    }

    fun wake(context: Context, channel: String) {
      WakeStore(context).woken += channel
      isDue = true
      val work = OneTimeWorkRequestBuilder<WakeWorker>()
        .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
      // Before Android 12 this would need a visible notification.
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) work.setExpedited(OutOfQuotaPolicy.RUN_AS_NON_EXPEDITED_WORK_REQUEST)
      WorkManager.getInstance(context).enqueueUniqueWork("vextr-wake", ExistingWorkPolicy.KEEP, work.build())
    }
  }
}
