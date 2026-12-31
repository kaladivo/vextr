package app.vextr.unifiedpush

import android.content.Context
import androidx.core.content.edit
import org.json.JSONObject

/** What has to outlive the process, because a push or a new address can arrive while the app is closed. */
internal class WakeStore(context: Context) {
  private val preferences = context.getSharedPreferences("unified-push", Context.MODE_PRIVATE)

  var distributor: String?
    get() = preferences.getString("distributor", null)
    set(value) = preferences.edit { putString("distributor", value) }

  var channels: Set<String>
    get() = preferences.getStringSet("channels", null).orEmpty()
    set(value) = preferences.edit { putStringSet("channels", value) }

  /** In seconds since 1970. */
  var lastWake: Long?
    get() = preferences.getLong("lastWake", 0).takeIf { it > 0 }
    set(value) = preferences.edit { putLong("lastWake", value ?: 0) }

  /** Channels that got a push, or a new address, and no run yet. */
  var woken: Set<String>
    get() = preferences.getStringSet("woken", null).orEmpty()
    set(value) = preferences.edit { putStringSet("woken", value) }

  fun addressOf(channel: String): Map<String, String>? {
    val address = JSONObject(preferences.getString(entryOf(channel), null) ?: return null)
    return address.keys().asSequence().associateWith(address::getString)
  }

  /** One entry for each, because addresses arrive on another thread than the one that registers. */
  fun setAddress(channel: String, address: Map<String, String>?) =
    preferences.edit { putString(entryOf(channel), address?.let { JSONObject(it).toString() }) }

  fun clear() = preferences.edit { clear() }

  private fun entryOf(channel: String) = "address:$channel"
}
