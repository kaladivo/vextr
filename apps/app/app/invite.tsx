import { useLocalSearchParams } from "expo-router";
import { InviteScreen } from "@/screens/start-people/bring/InviteScreen";

export default function InviteRoute() {
  const { link } = useLocalSearchParams<{ link?: string }>();
  return <InviteScreen key={link} link={link} />;
}
