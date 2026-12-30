import { useLocalSearchParams } from "expo-router";
import { OfferPhotosScreen } from "@/screens/market/OfferPhotosScreen";

export default function OfferPhotosRoute() {
  return <OfferPhotosScreen {...useLocalSearchParams<{ id: string }>()} />;
}
