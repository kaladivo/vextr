import { useLocalSearchParams } from "expo-router";
import { ServerScreen } from "@/screens/start-people/account/ServerScreen";

export default function ServerRoute() {
  return <ServerScreen {...useLocalSearchParams<{ kind: string; address: string }>()} />;
}
