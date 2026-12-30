import { useLocalSearchParams } from "expo-router";
import { MyOfferScreen } from "@/screens/offers/MyOfferScreen";

export default function MyOfferRoute() {
  return <MyOfferScreen {...useLocalSearchParams<{ id: string }>()} />;
}
