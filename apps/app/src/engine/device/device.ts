import type { Preferences } from "@/model/account";
import type { Access, Notice, NoticeText } from "@/model/app";
import type { PickedPhoto } from "@/model/shared";
import type { UnifiedPush } from "@vextr/unified-push";
import type { Database } from "../storage/database";

export type AddressBook = {
  /** The system shows only some of them. */
  readonly limited: boolean;
  readonly people: readonly { readonly name: string; readonly picture?: string | undefined; readonly numbers: readonly string[] }[];
};

/** A new file without location, camera model, or anything else about the original. */
export type CleanPhoto = {
  readonly bytes: Uint8Array<ArrayBuffer>;
  readonly mimeType: string;
  readonly width: number;
  readonly height: number;
  readonly blurhash: string | null;
};

/** What differs between a phone, a browser, and a test. */
export type Device = {
  /** Of the app. */
  readonly version: string;
  /** Keychain, Keystore, or the local storage of a browser. */
  readonly secrets: {
    read(name: string): Promise<string | null>;
    write(name: string, value: string): Promise<void>;
    remove(name: string): Promise<void>;
  };
  /** Rejects with `StorageRefused`. */
  openDatabase(secret: Uint8Array, options?: { readonly memoryOnly: boolean }): Promise<Database>;
  /** False when Vextr is open in another tab. `onLost` runs when another one takes over. */
  claim(options: { readonly takeOver: boolean; readonly onLost: () => void }): Promise<boolean>;
  restart(): void;
  openSettings(): void;
  openLink(url: string): void;
  /** From its settings, such as "CZ". For numbers that were saved without a calling code. */
  readonly region: string | null;
  readonly languages: readonly string[];
  /** Of the page that led here, such as the Czech landing page. It counts until the person picks one. */
  readonly linkLanguage: Preferences["language"];
  isActive(): boolean;
  /** Also runs when the network comes back. */
  onActive(listener: (isActive: boolean) => void): void;
  /** Phones freeze an app that is not on the screen. */
  readonly sleepsInBackground: boolean;
  isOffline(): boolean;
  /** Null on the web. */
  readonly contacts: {
    access(): Promise<Access | "limited">;
    /** Asks the system when it was never asked. Null when it says no. */
    read(ask?: boolean): Promise<AddressBook | null>;
    choose(): Promise<void>;
  } | null;
  readonly camera: { access(): Promise<Access>; ask(): Promise<Access> };
  readonly notifications: {
    access(): Promise<Access>;
    ask(): Promise<Access>;
    /** One with the same `id` replaces the one before. */
    show(id: string, text: NoticeText, notice: Notice): void;
    /** Shown by the system at a time in seconds, also when the app is closed. Null takes it back. Browsers cannot do it. */
    plan(id: string, planned: { readonly text: NoticeText; readonly notice: Notice; readonly at: number } | null): void;
    /** Also what is planned. */
    clear(): void;
    onOpened(listener: (notice: Notice) => void): void;
    readonly canBeLate: boolean;
  };
  readonly photos: {
    /** `size` is the longest side. Null when the file is not a picture. */
    clean(photo: PickedPhoto, size: number): Promise<CleanPhoto | null>;
    /** An address for the picture on this device. `name` is made of letters and digits. */
    keep(name: string, bytes: Uint8Array<ArrayBuffer>, mimeType: string): string;
    /** Null when it is no longer there. */
    find(name: string): string | null;
    forget(name: string): void;
    clear(): void;
  };
  addToCalendar(event: { readonly title: string; readonly place: string | null; readonly at: number }): Promise<"added" | "denied" | "unavailable">;
  /** Null where nothing can wake the app. */
  readonly push: UnifiedPush | null;
  /** A push does not start the app. Its letter is what the browser shows. */
  readonly showsLetters: boolean;
  /**
   * The system calls `run` when something wakes the app, and from time to time while the app is in the background.
   * `time` is in milliseconds, for a system that gives less than usual.
   */
  runInBackground(run: (time?: number) => Promise<void>): void;
};
