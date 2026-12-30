import { useLocalSearchParams } from "expo-router";
import { PhoneScreen } from "@/screens/start-people/bring/PhoneScreen";

export default function PhoneRoute() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  return <PhoneScreen from={from === "account" ? from : undefined} />;
}
