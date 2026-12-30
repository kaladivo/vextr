import { useLocalSearchParams } from "expo-router";
import { EditOfferScreen } from "@/screens/offers/EditOfferScreen";

export default function EditOfferRoute() {
  return <EditOfferScreen {...useLocalSearchParams<{ id: string }>()} />;
}
