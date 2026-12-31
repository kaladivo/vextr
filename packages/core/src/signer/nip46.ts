import { KIND } from "../kinds";
import type { Pool } from "../net/pool";
import type { RelayUrl } from "../net/url";
import { check, parsed, readArray, readFields, readHex, readJson } from "../parse";
import { bytesToHex, hexToBytes, isValidSecretKey, keyPair, randomBytes, randomKeyPair } from "../secp";
import type { Hex, KeyPair, Secp } from "../secp";
import { readRelayList } from "../tags";
import { unixNow } from "../time";
import { createDeadline } from "./deadline";
import { readResponse } from "./nip46-message";
import { createRpc, SIGNER_OVERLAP, type Rpc } from "./nip46-rpc";
import { formatConnectUri, type BunkerUri } from "./nip46-uri";
import { checkSigned, SignerError, type Signer } from "./signer";

/** Everything needed to use the signer again after a restart. Contains a secret, so it belongs in secure storage. */
export type Nip46Session = {
  readonly clientSecret: Hex;
  readonly signer: Hex;
  readonly user: Hex;
  readonly relays: readonly RelayUrl[];
};

export type Nip46Options = {
  readonly secp: Secp;
  readonly pool: Pool;
  /** Called after connecting and whenever the signer moves to other relays. Save it each time. */
  readonly onSession: (session: Nip46Session) => void;
  /** Open this page for the user, who confirms a request there. */
  readonly onAuthUrl?: (url: string) => void;
  /** Default: the three things Vextr needs. */
  readonly permissions?: readonly string[];
  /** Third parties see this name, so it does not say Vextr. */
  readonly clientName?: string;
};

export type Nip46Signer = Signer & {
  /** Tells the signer that the session is over, then closes. The app deletes the saved session itself. */
  logout(): Promise<void>;
};

/** Confirming the npub at the verifier, the proof on reveal, and my private contact lists. */
export const DEFAULT_PERMISSIONS = [`sign_event:${KIND.httpAuth}`, "nip44_encrypt", "nip44_decrypt"] as const;
const DEFAULT_NAME = "Nostr client";
const CONNECT_TIMEOUT = 120_000;
const SHORT_TIMEOUT = 10_000;

export function parseNip46Session(value: unknown): Nip46Session | null {
  return parsed(() => {
    const fields = readFields(value, "session");
    const clientSecret = readHex(fields.clientSecret, "client key");
    check(isValidSecretKey(hexToBytes(clientSecret)), "client key");
    return {
      clientSecret,
      signer: readHex(fields.signer, "signer"),
      user: readHex(fields.user, "user"),
      relays: readRelayList(readArray(fields.relays, "relays", (relay) => relay)),
    };
  });
}

/** The user pasted or scanned a `bunker://` link from the signer. */
export async function connectBunker(bunker: BunkerUri, options: Nip46Options): Promise<Nip46Signer> {
  const client = randomKeyPair(options.secp);
  const { signer, relays, secret = "" } = bunker;
  const rpc = openRpc(options, client, signer, relays);
  try {
    const metadata = JSON.stringify({ name: options.clientName ?? DEFAULT_NAME });
    const answer = await rpc.request("connect", [signer, secret, permissionsOf(options), metadata], CONNECT_TIMEOUT);
    if (answer !== "ack" && (secret === "" || answer !== secret)) {
      throw new SignerError("invalid", "The signer did not confirm the connection");
    }
    return await finishConnecting(options, client, signer, relays, rpc);
  } catch (error) {
    rpc.close();
    throw error;
  }
}

export type NostrConnect = {
  /** Show it as a QR code, or open it to start a signer app on the same phone. */
  readonly uri: string;
  /** Settles when the signer has connected, when the time is up, or when `cancel` was called. */
  readonly signer: Promise<Nip46Signer>;
  cancel(): void;
};

/** We show a `nostrconnect://` link and wait for the signer. Pick relays that keep ephemeral events for minutes. */
export function startNostrConnect(relays: readonly RelayUrl[], options: Nip46Options, timeoutMs = 300_000): NostrConnect {
  const client = randomKeyPair(options.secp);
  const secret = bytesToHex(randomBytes(16));
  const uri = formatConnectUri({
    client: client.pk,
    relays,
    secret,
    permissions: permissionsOf(options),
    name: options.clientName ?? DEFAULT_NAME,
  });
  const found = waitForSecret(options, client, relays, secret, timeoutMs);
  const signer = found.signer.then(async (remote) => {
    const rpc = openRpc(options, client, remote, relays);
    try {
      return await finishConnecting(options, client, remote, relays, rpc);
    } catch (error) {
      rpc.close();
      throw error;
    }
  });
  return { uri, signer, cancel: found.cancel };
}

/** Needs no network until the first request. */
export function resumeNip46(session: Nip46Session, options: Nip46Options): Nip46Signer {
  const client = keyPair(options.secp, hexToBytes(session.clientSecret));
  const rpc = openRpc(options, client, session.signer, session.relays);
  let asked = false;

  async function followRelays() {
    if (asked) return;
    asked = true;
    const relays = await askForRelays(rpc);
    if (!relays) return;
    rpc.useRelays(relays);
    options.onSession({ ...session, relays });
  }

  return toSigner(options.secp, session.user, {
    ...rpc,
    async request(method, params, timeoutMs) {
      const answer = await rpc.request(method, params, timeoutMs);
      void followRelays();
      return answer;
    },
  });
}

function permissionsOf(options: Nip46Options): string {
  return (options.permissions ?? DEFAULT_PERMISSIONS).join(",");
}

function openRpc(options: Nip46Options, client: KeyPair, signer: Hex, relays: readonly RelayUrl[]): Rpc {
  const { secp, pool, onAuthUrl } = options;
  return createRpc({ secp, pool, client, signer, relays, onAuthUrl });
}

/** Whoever returns the secret is the signer. It learned the secret from the link on our screen. */
function waitForSecret(
  { secp, pool }: Nip46Options,
  client: KeyPair,
  relays: readonly RelayUrl[],
  secret: string,
  timeoutMs: number,
): { signer: Promise<Hex>; cancel(): void } {
  let cancel!: () => void;
  const signer = new Promise<Hex>((resolve, reject) => {
    const end = (error?: SignerError) => {
      deadline.clear();
      stop();
      if (error) reject(error);
    };
    const deadline = createDeadline(pool, () => end(new SignerError("timeout", "No signer connected")));
    deadline.set(timeoutMs);
    cancel = () => end(new SignerError("closed", "Cancelled"));
    const stop = pool.subscribe({
      lane: "signer",
      requests: relays.map((relay) => ({
        relay,
        filter: { kinds: [KIND.remoteSigning], "#p": [client.pk], since: unixNow() - SIGNER_OVERLAP },
      })),
      overlap: SIGNER_OVERLAP,
      onEvent(event) {
        if (readResponse(secp, client, event)?.result !== secret) return;
        end();
        resolve(event.pubkey);
      },
    });
  });
  return { signer, cancel };
}

async function finishConnecting(
  options: Nip46Options,
  client: KeyPair,
  signer: Hex,
  firstRelays: readonly RelayUrl[],
  rpc: Rpc,
): Promise<Nip46Signer> {
  const relays = (await askForRelays(rpc)) ?? firstRelays;
  if (relays !== firstRelays) rpc.useRelays(relays);
  const answer = await rpc.request("get_public_key", []);
  const user = parsed(() => readHex(answer, "user"));
  if (user === null) throw new SignerError("invalid", "The signer returned no public key");
  options.onSession({ clientSecret: bytesToHex(client.sk), signer, user, relays });
  return toSigner(options.secp, user, rpc);
}

/** The signer's current relays, or null when nothing changes. Old signers do not know this question. */
async function askForRelays(rpc: Rpc): Promise<RelayUrl[] | null> {
  const answer = await rpc.request("switch_relays", [], SHORT_TIMEOUT).catch(() => "");
  return parsed(() => readRelayList(readArray(readJson(answer, "relays"), "relays", (relay) => relay)));
}

function toSigner(secp: Secp, user: Hex, rpc: Rpc): Nip46Signer {
  return {
    publicKey: user,
    async signEvent({ kind, created_at, tags, content }) {
      const template = { kind, created_at, tags, content };
      const answer = await rpc.request("sign_event", [JSON.stringify(template)]);
      return checkSigned(secp, template, user, parsed(() => readJson(answer, "event")));
    },
    nip44Encrypt: (peer, plaintext) => rpc.request("nip44_encrypt", [peer, plaintext]),
    nip44Decrypt: (peer, payload) => rpc.request("nip44_decrypt", [peer, payload]),
    close: rpc.close,
    async logout() {
      await rpc.request("logout", [], SHORT_TIMEOUT).catch(() => {});
      rpc.close();
    },
  };
}
