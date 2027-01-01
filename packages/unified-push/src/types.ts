export type PushAddress = {
  readonly url: string;
  /** For RFC 8291: the public key of the phone, uncompressed, and the shared secret. Both base64url. */
  readonly p256dh: string;
  readonly auth: string;
};

/** At Google or Apple, `expo:<token>/<name>`. They take no sealed letter. */
export type ExpoAddress = { readonly url: string; readonly platform: "android" | "ios" };

/** A push that Google hands to JavaScript, past every distributor. */
export type GooglePush = {
  /** Whether this build knows a project at Firebase and the phone has the Play services. */
  isAvailable(): boolean;
  /** Starts a run for this channel, like a push of a distributor. */
  onPush(channel: string): void;
};

/** Wakes the closed app through a distributor, another app that keeps a connection to a push server. */
export type UnifiedPush = {
  /** The installed ones. */
  distributors(): readonly { readonly id: string; readonly name: string }[];
  /** Call it at every start, and `register` after it. A change ends all channels and deletes what is stored here. */
  use(distributor: string | null): void;
  /** The complete list. Others are unregistered. Also at every start, because a distributor may change its addresses. */
  register(channels: readonly string[]): void;
  /** By channel. One is missing until the distributor has answered. */
  addresses(): Readonly<Record<string, PushAddress | ExpoAddress>>;
  onAddresses(listener: () => void): void;
  /** Only of a browser: ends when it has given an address or refused one. */
  settled?(): Promise<void>;
  /** In seconds since 1970. */
  lastWake(): number | null;
  /** The channels that got a push since the last `forgetWoken`. The app may start only after it. */
  woken(): readonly string[];
  forgetWoken(): void;
};
