import { useLocalSearchParams } from "expo-router";
import { InviteScreen } from "@/screens/start-people/bring/InviteScreen";

export default function InviteRoute() {
  return <InviteScreen {...useLocalSearchParams<{ link?: string }>()} />;
}
