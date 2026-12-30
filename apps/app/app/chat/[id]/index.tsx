import { useLocalSearchParams } from "expo-router";
import { ChatScreen } from "@/screens/chats/ChatScreen";

export default function ChatRoute() {
  return <ChatScreen {...useLocalSearchParams<{ id: string }>()} />;
}
