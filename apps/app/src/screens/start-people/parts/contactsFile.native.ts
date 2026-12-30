/** Phones have an address book, so only browsers need a file. */
export const pickContactsFile = async (): Promise<string | null> => null;

export const useDroppedFile = (_onDrop: (text: string) => void) => false;
