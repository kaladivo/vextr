import { useLocalSearchParams } from "expo-router";
import { TradeScreen } from "@/screens/chats/TradeScreen";

export default function TradeRoute() {
  return <TradeScreen {...useLocalSearchParams<{ id: string; reveal?: string }>()} />;
}
