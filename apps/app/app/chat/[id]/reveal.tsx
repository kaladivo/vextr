import { useLocalSearchParams } from "expo-router";
import { RevealScreen } from "@/screens/chats/RevealScreen";

export default function RevealRoute() {
  return <RevealScreen {...useLocalSearchParams<{ id: string }>()} />;
}
