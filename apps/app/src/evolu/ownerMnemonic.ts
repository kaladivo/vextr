const key = "vextr.ownerMnemonic";

export const readOwnerMnemonic = (): string | null => localStorage.getItem(key);

export const writeOwnerMnemonic = (mnemonic: string): void =>
  localStorage.setItem(key, mnemonic);
