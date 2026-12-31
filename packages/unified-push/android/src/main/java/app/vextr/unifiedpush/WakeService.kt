package app.vextr.unifiedpush

import org.unifiedpush.android.connector.FailedReason
import org.unifiedpush.android.connector.PushService
import org.unifiedpush.android.connector.data.PushEndpoint
import org.unifiedpush.android.connector.data.PushMessage

/** The library starts it for every answer of the distributor, also while the app is closed. */
class WakeService : PushService() {
  private val store by lazy { WakeStore(this) }

  override fun onMessage(message: PushMessage, instance: String) {
    store.lastWake = System.currentTimeMillis() / 1000
    wake(instance)
  }

  override fun onNewEndpoint(endpoint: PushEndpoint, instance: String) {
    val keys = endpoint.pubKeySet ?: return
    val address = mapOf("url" to endpoint.url, "p256dh" to keys.pubKey, "auth" to keys.auth)
    // Every registration is answered, mostly with the address we have.
    if (store.addressOf(instance) == address) return
    store.setAddress(instance, address)
    onAddresses?.invoke()
    wake(instance)
  }

  private fun wake(channel: String) {
    store.woken += channel
    WakeWorker.enqueue(this)
  }

  override fun onUnregistered(instance: String) {
    store.setAddress(instance, null)
    onAddresses?.invoke()
  }

  /** The app registers again at its next start. */
  override fun onRegistrationFailed(reason: FailedReason, instance: String) = Unit

  companion object {
    /** Set while JavaScript runs. */
    internal var onAddresses: (() -> Unit)? = null
  }
}
