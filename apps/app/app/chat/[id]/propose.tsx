import { useLocalSearchParams } from "expo-router";
import { ProposeScreen } from "@/screens/chats/ProposeScreen";

export default function ProposeRoute() {
  return <ProposeScreen {...useLocalSearchParams<{ id: string }>()} />;
}
