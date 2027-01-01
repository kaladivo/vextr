import { reloadAppAsync } from "expo";
import { unifiedPush } from "@vextr/unified-push";
import * as BackgroundTask from "expo-background-task";
import * as Calendar from "expo-calendar/legacy";
import { Camera } from "expo-camera";
import Constants from "expo-constants";
import * as Contacts from "expo-contacts/legacy";
import { Directory, File, Paths } from "expo-file-system";
import { Image } from "expo-image";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { getLocales } from "expo-localization";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import * as TaskManager from "expo-task-manager";
import { AppState, Linking, Platform } from "react-native";
import { openEvolu } from "@/evolu/database";
import { run } from "@/evolu/run";
import type { Access, Notice } from "@/model/app";
import type { PickedPhoto } from "@/model/shared";
import type { CleanPhoto, Device } from "./device";
import { linkLanguage } from "./linkLanguage";
import { versionOf } from "./version";

/** Not in backups and not on other devices of the same Apple account. Readable while the phone is locked, for background work. */
const SECRET = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };
const TASK = "vextr-check";
const CHANNEL = "default";
const EVENT_LENGTH = 3_600_000;

let backgroundWork: () => Promise<void> = async () => {};

// The system may start only this code, without any screen, so it has to be known as soon as the bundle runs.
TaskManager.defineTask(TASK, async () => {
  await backgroundWork();
  return BackgroundTask.BackgroundTaskResult.Success;
});

const pictures = new Directory(Paths.cache, "pictures");
// Photos that were picked and not sent before the app ended last time. They still have the place where they were taken.
remove(new Directory(Paths.cache, "ImagePicker"));
emptyTemporary();

export const device: Device = {
  version: versionOf(Constants.expoConfig),
  secrets: {
    read: (name) => SecureStore.getItemAsync(name, SECRET),
    write: (name, value) => SecureStore.setItemAsync(name, value, SECRET),
    remove: (name) => SecureStore.deleteItemAsync(name, SECRET),
  },
  openDatabase: (secret, options) => openEvolu(run, secret, options),
  claim: async () => true,
  restart: () => void reloadAppAsync(),
  openLink: (url) => void Linking.openURL(url),
  openSettings: () => void Linking.openSettings(),
  region: getLocales()[0]?.regionCode ?? null,
  languages: getLocales().map(({ languageCode }) => languageCode ?? ""),
  linkLanguage,
  isActive: () => AppState.currentState === "active",
  onActive: (listener) => void AppState.addEventListener("change", (state) => listener(state === "active")),
  sleepsInBackground: true,
  /** The connections tell it soon enough. */
  isOffline: () => false,
  contacts: {
    async access() {
      const permission = await Contacts.getPermissionsAsync();
      return permission.accessPrivileges === "limited" ? "limited" : accessOf(permission);
    },
    async read(ask = true) {
      const permission = await (ask ? Contacts.requestPermissionsAsync() : Contacts.getPermissionsAsync());
      if (!permission.granted) return null;
      const fields = [Contacts.Fields.Name, Contacts.Fields.PhoneNumbers];
      const { data } = await Contacts.getContactsAsync({ fields: [...fields, Contacts.Fields.Image] }).catch(() => Contacts.getContactsAsync({ fields }));
      return {
        limited: permission.accessPrivileges === "limited",
        people: data.map(({ name, image, phoneNumbers = [] }) => ({
          name,
          picture: image?.uri,
          numbers: phoneNumbers.flatMap(({ number }) => number ?? []),
        })),
      };
    },
    async choose() {
      if (Platform.OS === "ios") await Contacts.presentAccessPickerAsync();
    },
  },
  camera: {
    access: async () => accessOf(await Camera.getCameraPermissionsAsync()),
    ask: async () => accessOf(await Camera.requestCameraPermissionsAsync()),
  },
  notifications: {
    access: async () => accessOf(await Notifications.getPermissionsAsync()),
    async ask() {
      // Android asks only once there is a channel.
      if (Platform.OS === "android") {
        await Notifications.setNotificationChannelAsync(CHANNEL, { name: "Vextr", importance: Notifications.AndroidImportance.DEFAULT });
      }
      return accessOf(await Notifications.requestPermissionsAsync());
    },
    show: (id, { title, body }, notice) =>
      void Notifications.scheduleNotificationAsync({
        identifier: id,
        content: { title, body, data: { notice } },
        trigger: Platform.OS === "android" ? { channelId: CHANNEL } : null,
      }),
    plan(id, planned) {
      if (!planned) return void Notifications.cancelScheduledNotificationAsync(id);
      const { text, notice, at } = planned;
      void Notifications.scheduleNotificationAsync({
        identifier: id,
        content: { ...text, data: { notice } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at * 1000, channelId: CHANNEL },
      });
    },
    clear() {
      void Notifications.dismissAllNotificationsAsync();
      void Notifications.cancelAllScheduledNotificationsAsync();
    },
    onOpened(listener) {
      const read = ({ notification }: Notifications.NotificationResponse) => {
        const { notice } = notification.request.content.data as { readonly notice?: Notice };
        if (notice) listener(notice);
      };
      const first = Notifications.getLastNotificationResponse();
      if (first) read(first);
      Notifications.addNotificationResponseReceivedListener(read);
    },
    canBeLate: true,
  },
  photos: {
    clean: cleanPhoto,
    keep(name, bytes) {
      pictures.create({ intermediates: true, idempotent: true });
      const file = new File(pictures, name);
      file.write(bytes);
      return file.uri;
    },
    find(name) {
      const file = new File(pictures, name);
      return file.exists ? file.uri : null;
    },
    forget(name) {
      const file = new File(pictures, name);
      if (file.exists) file.delete();
    },
    clear() {
      void Image.clearMemoryCache();
      void Image.clearDiskCache();
      // Also what the image picker, the camera and the network left there.
      for (const entry of Paths.cache.list()) remove(entry);
      emptyTemporary();
    },
  },
  async addToCalendar({ title, place, at }) {
    const start = at * 1000;
    // The system shows its own form, which needs no permission.
    await Calendar.createEventInCalendarAsync({
      title,
      location: place,
      startDate: new Date(start),
      endDate: new Date(start + EVENT_LENGTH),
    });
    return "added";
  },
  push: unifiedPush,
  showsLetters: false,
  runInBackground(work) {
    backgroundWork = work;
    void BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 15 });
  },
};

function accessOf({ granted, canAskAgain, status }: { granted: boolean; canAskAgain: boolean; status: string }): Access {
  if (granted) return "allowed";
  return status === "undetermined" || (Platform.OS === "android" && canAskAgain) ? "not asked" : "denied";
}

/** The system keeps some folders for itself. */
function remove(entry: File | Directory) {
  try {
    if (entry.exists) entry.delete();
  } catch (error) {
    console.warn("A file in the cache stayed", error instanceof Error ? error.name : "");
  }
}

/** The iOS picker for square pictures leaves a copy of the original there. */
function emptyTemporary() {
  const temporary = new Directory(Paths.cache.parentDirectory.parentDirectory, "tmp");
  if (Platform.OS === "ios" && temporary.exists) for (const entry of temporary.list()) remove(entry);
}

async function cleanPhoto({ uri, width, height }: PickedPhoto, size: number): Promise<CleanPhoto | null> {
  try {
    const context = ImageManipulator.manipulate(uri);
    if (Math.max(width, height) > size) context.resize(width > height ? { width: size } : { height: size });
    const image = await context.renderAsync();
    const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
    const file = new File(saved.uri);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const blurhash = await Image.generateBlurhashAsync(saved.uri, [4, 3]);
    file.delete();
    // The one of the picker still has the place where it was taken.
    if (uri.startsWith(Paths.cache.uri)) remove(new File(uri));
    emptyTemporary();
    return { bytes, mimeType: "image/jpeg", width: saved.width, height: saved.height, blurhash };
  } catch {
    return null;
  }
}
