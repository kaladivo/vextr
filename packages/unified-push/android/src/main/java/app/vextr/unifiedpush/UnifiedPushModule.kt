package app.vextr.unifiedpush

import android.content.Context
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.unifiedpush.android.connector.UnifiedPush

class UnifiedPushModule : Module() {
  private val context: Context
    get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()
  private val store by lazy { WakeStore(context) }

  override fun definition() = ModuleDefinition {
    Name("VextrUnifiedPush")
    Events("onAddresses")

    OnCreate { WakeService.onAddresses = { sendEvent("onAddresses") } }
    OnDestroy { WakeService.onAddresses = null }

    Function("distributors") {
      val apps = context.packageManager
      UnifiedPush.getDistributors(context).map { id ->
        mapOf("id" to id, "name" to apps.getApplicationLabel(apps.getApplicationInfo(id, 0)).toString())
      }
    }

    Function("use") { distributor: String? ->
      if (distributor == store.distributor) return@Function
      UnifiedPush.removeDistributor(context)
      store.clear()
      store.distributor = distributor
    }

    Function("register") { channels: Set<String> ->
      val distributor = store.distributor
      val wanted = if (distributor in UnifiedPush.getDistributors(context)) channels else emptySet()
      for (channel in store.channels - wanted) {
        UnifiedPush.unregister(context, channel)
        store.setAddress(channel, null)
      }
      store.channels = wanted
      if (distributor == null) return@Function
      // The library forgets it together with the last channel.
      UnifiedPush.saveDistributor(context, distributor)
      for (channel in wanted) UnifiedPush.register(context, channel)
    }

    Function("addresses") {
      store.channels.mapNotNull { channel -> store.addressOf(channel)?.let { channel to it } }.toMap()
    }

    Function("hasGoogle") {
      // The build makes this string from google-services.json.
      val isConfigured = context.resources.getIdentifier("google_app_id", "string", context.packageName) != 0
      isConfigured && runCatching { context.packageManager.getPackageInfo("com.google.android.gms", 0) }.isSuccess
    }
    Function("onPush") { channel: String -> WakeWorker.onPush(context, channel) }

    Function("lastWake") { store.lastWake }
    Function("woken") { store.woken.toList() }
    Function("forgetWoken") { store.woken = emptySet() }
  }
}
