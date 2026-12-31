import { useLocalSearchParams } from "expo-router";
import { ConnectingScreen } from "@/screens/start-people/people/ConnectingScreen";

export default function ConnectingRoute() {
  return <ConnectingScreen {...useLocalSearchParams<{ name?: string }>()} />;
}
