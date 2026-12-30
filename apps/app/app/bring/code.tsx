import { useLocalSearchParams } from "expo-router";
import { SmsCodeScreen } from "@/screens/start-people/bring/SmsCodeScreen";

export default function SmsCodeRoute() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  return <SmsCodeScreen from={from === "account" ? from : undefined} />;
}
