import { useLocalSearchParams } from "expo-router";
import { RequestScreen } from "@/screens/market/RequestScreen";

export default function RequestRoute() {
  return <RequestScreen {...useLocalSearchParams<{ id: string }>()} />;
}
