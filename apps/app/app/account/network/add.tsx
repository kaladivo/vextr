import { useLocalSearchParams } from "expo-router";
import { AddServerScreen } from "@/screens/start-people/account/AddServerScreen";

export default function AddServerRoute() {
  return <AddServerScreen {...useLocalSearchParams<{ kind: string }>()} />;
}
