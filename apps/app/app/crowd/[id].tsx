import { useLocalSearchParams } from "expo-router";
import { CrowdScreen } from "@/screens/market/CrowdScreen";

export default function CrowdRoute() {
  return <CrowdScreen {...useLocalSearchParams<{ id: string }>()} />;
}
