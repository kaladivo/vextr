import type { SmsProvider } from "./provider";

export const FAKE_CODE = "000000";

export const fakeProvider: SmsProvider = {
  send: async (phoneNumber) => phoneNumber,
  check: async (_reference, code) => code === FAKE_CODE,
};
