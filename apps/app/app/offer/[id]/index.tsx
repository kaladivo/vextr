import { useLocalSearchParams } from "expo-router";
import { OfferScreen } from "@/screens/market/OfferScreen";

export default function OfferRoute() {
  return <OfferScreen {...useLocalSearchParams<{ id: string }>()} />;
}
