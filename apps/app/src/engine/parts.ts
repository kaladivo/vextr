import { createAddressBook } from "./addressBook";
import { createChats } from "./chats";
import { createChatsState } from "./chatsState";
import { createChecks } from "./checks";
import type { Config } from "./config";
import type { Device } from "./device/device";
import { createDirectories } from "./directories";
import { createDiscovery } from "./discovery";
import { createFriends } from "./friends";
import { createIntake } from "./intake";
import { createNostr } from "./nostr";
import { createNotices } from "./notices";
import { createOffersState } from "./offersState";
import { createPhotos } from "./photos";
import { createPosting } from "./posting";
import { createPrices } from "./prices";
import { createRelays } from "./relays";
import { createReports } from "./reports";
import { createReveal } from "./reveal";
import { createState } from "./state";
import { createWakes } from "./wakes";

/** Everything that works below the screens. Each part names what it needs. */
export function createParts(config: Config, device: Device) {
  const state = createState(config);
  const offers = createOffersState(state);
  const chatsState = createChatsState(state, offers);
  const notices = createNotices(state, device);
  const intake = createIntake(state, offers, chatsState, notices.onMessage);
  const relays = createRelays(state, intake, device);
  const friends = createFriends(state, relays, notices.onFriend);
  const checks = createChecks(state);
  const discovery = createDiscovery(state, relays, friends, checks);
  const directories = createDirectories(state, discovery);
  const photos = createPhotos(state, offers, device, directories.clockError);
  const posting = createPosting(state, offers, relays, photos, device.isActive);
  const reports = createReports(state, offers, intake, relays, directories, device);
  const nostr = createNostr(state, relays, friends, directories, discovery, device);
  const reveal = createReveal(state, chatsState, directories, nostr, photos);
  const chats = createChats(state, chatsState, relays, photos, reveal.source);
  const prices = createPrices(state);
  const addressBook = createAddressBook(state, device);
  const wakes = createWakes(state, offers, chatsState, intake, notices, directories, device);
  return { device, state, offers, chatsState, notices, intake, relays, friends, checks, discovery, directories, posting, photos, reports, nostr, reveal, chats, prices, addressBook, wakes };
}
export type Parts = ReturnType<typeof createParts>;
