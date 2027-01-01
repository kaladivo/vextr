import { AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY } from "expo-secure-store";

/** Not in backups and not on other devices of the same Apple account. Readable while the phone is locked, for background work. */
export const SECRET = { keychainAccessible: AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };
