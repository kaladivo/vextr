import { useLocalSearchParams } from "expo-router";
import { RevealedScreen } from "@/screens/chats/RevealedScreen";

export default function RevealedRoute() {
  return <RevealedScreen {...useLocalSearchParams<{ id: string }>()} />;
}
