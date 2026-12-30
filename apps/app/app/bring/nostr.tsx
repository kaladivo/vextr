import { useLocalSearchParams } from "expo-router";
import { NostrScreen } from "@/screens/start-people/bring/NostrScreen";

export default function NostrRoute() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  return <NostrScreen from={from === "account" ? from : undefined} />;
}
