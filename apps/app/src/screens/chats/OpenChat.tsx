import { Redirect } from "expo-router";
import type { ReactNode } from "react";
import { type Chat, useChat } from "@/model";
import { NoChatSheet } from "./NoChatSheet";

/** For the sheets that only make sense while both can write. An old link to one of them leads to the chat. */
export function OpenChat({ id, children }: { readonly id: string; readonly children: (chat: Chat) => ReactNode }) {
  const page = useChat(id);
  if (page.state !== "ready") return <NoChatSheet isLoading={page.state === "loading"} />;
  if (page.chat.phase.type !== "open") return <Redirect href={{ pathname: "/chat/[id]", params: { id } }} />;
  return children(page.chat);
}
