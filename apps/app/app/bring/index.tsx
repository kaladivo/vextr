import { useLocalSearchParams } from "expo-router";
import { BringScreen } from "@/screens/start-people/bring/BringScreen";

export default function BringRoute() {
  return <BringScreen isAfterPeople={useLocalSearchParams<{ from?: string }>().from === "people"} />;
}
