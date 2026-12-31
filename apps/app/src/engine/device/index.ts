import { encode as encodeBlurhash } from "blurhash";
import Constants from "expo-constants";
import { getLocales } from "expo-localization";
import { openEvolu } from "@/evolu/database";
import { run } from "@/evolu/run";
import type { Access } from "@/model/app";
import type { PickedPhoto } from "@/model/shared";
import { GENERAL, type Opened } from "@/serviceWorker/notices";
import type { CleanPhoto, Device } from "./device";
import { linkLanguage } from "./linkLanguage";
import { versionOf } from "./version";
import { webPush } from "./webPush";

const LOCK = "vextr";
const EVENT_LENGTH = 3_600_000;
const JPEG = "image/jpeg";

/** The browser. Its local storage is readable for every script on this page and for people with access to the computer. */
export const device: Device = {
  version: versionOf(Constants.expoConfig),
  secrets: {
    read: async (name) => localStorage.getItem(name),
    write: async (name, value) => localStorage.setItem(name, value),
    remove: async (name) => localStorage.removeItem(name),
  },
  openDatabase: (secret, options) => openEvolu(run, secret, options),
  claim: ({ takeOver, onLost }) =>
    new Promise((resolve) => {
      const options = takeOver ? { steal: true } : { ifAvailable: true };
      navigator.locks
        .request(LOCK, options, (lock) => {
          resolve(lock !== null);
          // Held until the tab closes.
          return lock ? new Promise(() => {}) : undefined;
        })
        .catch(() => {
          if (!isLeaving) onLost();
        });
    }),
  restart: () => location.reload(),
  openSettings() {},
  openLink: (url) => void window.open(url, "_blank", "noopener"),
  // Firefox often says only the language, such as "sk".
  region: getLocales()[0]?.regionCode ?? new Intl.Locale(getLocales()[0]?.languageCode ?? "cs").maximize().region ?? null,
  languages: getLocales().map(({ languageCode }) => languageCode ?? ""),
  linkLanguage,
  isActive: () => document.visibilityState === "visible",
  onActive(listener) {
    const tell = () => listener(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", tell);
    addEventListener("online", tell);
    addEventListener("offline", tell);
  },
  sleepsInBackground: false,
  isOffline: () => !navigator.onLine,
  contacts: null,
  camera: { access: () => cameraAccess(), ask: askForCamera },
  notifications: {
    access: async () => notificationAccess(),
    async ask() {
      if ("Notification" in globalThis) await Notification.requestPermission();
      return notificationAccess();
    },
    // By the service worker, because browsers on phones do not take notices from a page.
    show: (id, { title, body }, notice) =>
      void navigator.serviceWorker?.ready.then(async (worker) => {
        await worker.showNotification(title, { body, tag: id, data: notice });
        await closeNotices(GENERAL);
      }),
    plan() {},
    clear: () => void closeNotices(),
    onOpened: (listener) =>
      navigator.serviceWorker?.addEventListener("message", ({ data }: MessageEvent<Opened>) => listener(data.opened)),
    canBeLate: false,
  },
  photos: {
    clean: cleanPhoto,
    keep(name, bytes, mimeType) {
      const uri = pictures.get(name) ?? URL.createObjectURL(new Blob([bytes], { type: mimeType }));
      pictures.set(name, uri);
      return uri;
    },
    find: (name) => pictures.get(name) ?? null,
    forget(name) {
      URL.revokeObjectURL(pictures.get(name) ?? "");
      pictures.delete(name);
    },
    clear() {
      for (const uri of pictures.values()) URL.revokeObjectURL(uri);
      pictures.clear();
    },
  },
  async addToCalendar({ title, place, at }) {
    const stamp = (milliseconds: number) => new Date(milliseconds).toISOString().replace(/[-:]|\.\d{3}/g, "");
    const escaped = (text: string) => text.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");
    const start = at * 1000;
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Vextr//EN",
      "BEGIN:VEVENT",
      `UID:${crypto.randomUUID()}`,
      `DTSTAMP:${stamp(Date.now())}`,
      `DTSTART:${stamp(start)}`,
      `DTEND:${stamp(start + EVENT_LENGTH)}`,
      `SUMMARY:${escaped(title)}`,
      ...(place ? [`LOCATION:${escaped(place)}`] : []),
      "END:VEVENT",
      "END:VCALENDAR",
    ];
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([lines.join("\r\n")], { type: "text/calendar" }));
    link.download = "vextr.ics";
    link.click();
    return "added";
  },
  push: webPush,
  showsLetters: true,
  /** A hidden tab keeps its connections. */
  runInBackground() {},
};

/** WebKit takes the lock from a page that is going away, which looks like another tab that takes over. */
let isLeaving = false;
addEventListener("pagehide", () => {
  isLeaving = true;
});

const pictures = new Map<string, string>();

const ACCESS: Record<PermissionState, Access> = { prompt: "not asked", granted: "allowed", denied: "denied" };

async function cameraAccess(): Promise<Access> {
  // Firefox does not know the name "camera".
  const status = await navigator.permissions.query({ name: "camera" }).catch(() => null);
  return status ? ACCESS[status.state] : "not asked";
}

async function askForCamera(): Promise<Access> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
    for (const track of stream.getTracks()) track.stop();
    return "allowed";
  } catch {
    return "denied";
  }
}

/** Whoever looks at the app sees what is new. */
function forgetGeneral() {
  if (document.visibilityState === "visible") void closeNotices(GENERAL);
}
document.addEventListener("visibilitychange", forgetGeneral);
forgetGeneral();

async function closeNotices(tag?: string) {
  const worker = await navigator.serviceWorker?.getRegistration();
  for (const notice of (await worker?.getNotifications({ tag })) ?? []) notice.close();
}

function notificationAccess(): Access {
  if (!("Notification" in globalThis)) return "denied";
  return Notification.permission === "default" ? "not asked" : ACCESS[Notification.permission];
}

async function cleanPhoto({ uri }: PickedPhoto, size: number): Promise<CleanPhoto | null> {
  const original = await fetch(uri)
    .then((response) => response.blob())
    .then((blob) => createImageBitmap(blob, { imageOrientation: "from-image" }))
    .catch(() => null);
  if (!original) return null;
  const scale = Math.min(1, size / Math.max(original.width, original.height));
  const [width, height] = [original.width, original.height].map((side) => Math.max(1, Math.round(side * scale))) as [number, number];
  const picture = draw(original, width, height);
  const small = draw(original, 32, 32).getImageData(0, 0, 32, 32);
  const blob = await picture.canvas.convertToBlob({ type: JPEG, quality: 0.8 });
  return {
    bytes: new Uint8Array(await blob.arrayBuffer()),
    mimeType: JPEG,
    width,
    height,
    blurhash: encodeBlurhash(small.data, 32, 32, 4, 3),
  };
}

function draw(image: ImageBitmap, width: number, height: number): OffscreenCanvasRenderingContext2D {
  const context = new OffscreenCanvas(width, height).getContext("2d");
  if (!context) throw new Error("No canvas");
  context.fillStyle = "white";
  context.fillRect(0, 0, width, height);
  context.drawImage(image, 0, 0, width, height);
  return context;
}
