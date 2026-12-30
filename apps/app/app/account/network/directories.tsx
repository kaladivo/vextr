import { useLocalSearchParams } from "expo-router";
import { DirectoryChangeScreen } from "@/screens/start-people/account/DirectoryChangeScreen";

export default function DirectoryChangeRoute() {
  return <DirectoryChangeScreen {...useLocalSearchParams<{ add?: string; remove?: string }>()} />;
}
