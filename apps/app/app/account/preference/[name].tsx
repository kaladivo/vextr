import { useLocalSearchParams } from "expo-router";
import { PreferenceScreen } from "@/screens/start-people/account/PreferenceScreen";

export default function PreferenceRoute() {
  return <PreferenceScreen {...useLocalSearchParams<{ name: string }>()} />;
}
