import { useLocalSearchParams } from "expo-router";
import { QrScreen } from "@/screens/start-people/bring/QrScreen";

/** `/bring/qr?show=scan` opens the camera first. */
export default function QrRoute() {
  const { show } = useLocalSearchParams<{ show?: string }>();
  return <QrScreen from={show === "scan" || show === "link" ? show : undefined} />;
}
