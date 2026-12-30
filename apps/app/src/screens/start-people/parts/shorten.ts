/** npub1f8...9k2c */
export const shortNpub = (npub: string) => (npub.length > 16 ? `${npub.slice(0, 7)}...${npub.slice(-4)}` : npub);
