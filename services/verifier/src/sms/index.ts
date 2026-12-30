import type { SmsConfig } from "../config";
import { fakeProvider } from "./fake";
import { PreludeProvider } from "./prelude";
import type { SmsProvider } from "./provider";

export const createSmsProvider = ({ provider }: SmsConfig): SmsProvider =>
  provider.type === "fake" ? fakeProvider : new PreludeProvider(provider.token, provider.baseUrl);
