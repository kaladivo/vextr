import { decrypt, encrypt, getConversationKey } from "nostr-tools/nip44";
import { finalizeEvent, generateSecretKey, getPublicKey } from "nostr-tools/pure";
import { parseEvent } from "../../src/index";


export type Request = { id: string; method: string; params: string[] };
type Reply = { id: string; result?: unknown; error?: string };

/** A NIP-46 signer on its own socket, built with nostr-tools so that both sides do not share our code. */
export async function startFakeSigner(
  relay: { readonly url: string },
  /** Return an answer to replace the normal one, "silent" to say nothing, or undefined for the normal one. */
  override: (request: Request, reply: (answer: Omit<Reply, "id">) => void) => Omit<Reply, "id"> | "silent" | undefined = () => undefined,
) {
  const signerKey = generateSecretKey();
  const userKey = generateSecretKey();
  const requests: Request[] = [];
  const socket = new WebSocket(relay.url);

  function send(client: string, reply: Reply, key = signerKey) {
    const content = encrypt(JSON.stringify(reply), getConversationKey(key, client));
    const created_at = Math.floor(Date.now() / 1000);
    socket.send(JSON.stringify(["EVENT", finalizeEvent({ kind: 24133, created_at, tags: [["p", client]], content }, key)]));
  }

  function answer({ method, params }: Request): Omit<Reply, "id"> {
    const [first = "", second = ""] = params;
    switch (method) {
      case "connect":
        return { result: second || "ack" };
      case "get_public_key":
        return { result: getPublicKey(userKey) };
      case "switch_relays":
        return { result: null };
      case "sign_event":
        return { result: JSON.stringify(finalizeEvent(JSON.parse(first), userKey)) };
      case "nip44_encrypt":
        return { result: encrypt(second, getConversationKey(userKey, first)) };
      case "nip44_decrypt":
        return { result: decrypt(second, getConversationKey(userKey, first)) };
      case "logout":
        return { result: "ack" };
      default:
        return { error: "unknown method" };
    }
  }

  await new Promise<void>((resolve) => {
    socket.addEventListener("open", () => {
      socket.send(JSON.stringify(["REQ", "s", { kinds: [24133], "#p": [getPublicKey(signerKey)] }]));
    });
    socket.addEventListener("message", ({ data }) => {
      const message: unknown[] = JSON.parse(String(data));
      if (message[0] === "EOSE") resolve();
      const event = message[0] === "EVENT" ? parseEvent(message[2]) : null;
      if (!event) return;
      const request: Request = JSON.parse(decrypt(event.content, getConversationKey(signerKey, event.pubkey)));
      requests.push(request);
      const custom = override(request, (late) => send(event.pubkey, { id: request.id, ...late }));
      if (custom !== "silent") send(event.pubkey, { id: request.id, ...(custom ?? answer(request)) });
    });
  });

  return {
    requests,
    send,
    signer: getPublicKey(signerKey),
    user: getPublicKey(userKey),
    userKey,
    bunker: (secret = "") =>
      `bunker://${getPublicKey(signerKey)}?relay=${encodeURIComponent(relay.url)}${secret && `&secret=${secret}`}`,
    close: () => socket.close(),
  };
}
