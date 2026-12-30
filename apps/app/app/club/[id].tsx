import { useLocalSearchParams } from "expo-router";
import { ClubScreen } from "@/screens/start-people/people/ClubScreen";

export default function ClubRoute() {
  return <ClubScreen {...useLocalSearchParams<{ id: string }>()} />;
}
