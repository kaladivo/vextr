import * as SecureStore from "expo-secure-store";

const key = "vextr.ownerMnemonic";

export const readOwnerMnemonic = (): string | null => SecureStore.getItem(key);

export const writeOwnerMnemonic = (mnemonic: string): void =>
  SecureStore.setItem(key, mnemonic);
