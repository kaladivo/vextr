import { requireNativeModule } from "expo";
import type { GooglePush, UnifiedPush } from "./types";

type VextrUnifiedPush = Omit<UnifiedPush, "onAddresses"> & {
  addListener(event: "onAddresses", listener: () => void): void;
  hasGoogle(): boolean;
  onPush(channel: string): void;
};

const native = requireNativeModule<VextrUnifiedPush>("VextrUnifiedPush");

export const unifiedPush: UnifiedPush | null = {
  distributors: native.distributors,
  use: native.use,
  register: native.register,
  addresses: native.addresses,
  onAddresses: (listener) => native.addListener("onAddresses", listener),
  lastWake: native.lastWake,
  woken: native.woken,
  forgetWoken: native.forgetWoken,
};

export const googlePush: GooglePush | null = { isAvailable: native.hasGoogle, onPush: native.onPush };
