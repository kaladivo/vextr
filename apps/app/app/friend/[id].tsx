import { useLocalSearchParams } from "expo-router";
import { FriendScreen } from "@/screens/start-people/people/FriendScreen";

export default function FriendRoute() {
  return <FriendScreen {...useLocalSearchParams<{ id: string }>()} />;
}
