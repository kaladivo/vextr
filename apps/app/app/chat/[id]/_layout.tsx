import { Stack } from "expo-router";
import { sheetRoute } from "@/ui/sheet/route";
import { useColours, useRoom } from "@/ui/theme";

export const unstable_settings = { anchor: "index" };

/** The sheets of a chat stand over it, also when a link opens them. */
export default function ChatLayout() {
  const colours = useColours();
  const { hasRail } = useRoom();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colours.page } }}>
      <Stack.Screen name="trade" options={sheetRoute} />
      <Stack.Screen name="propose" options={sheetRoute} />
      <Stack.Screen name="reveal" options={sheetRoute} />
      {/* A page on a phone and a dialog beside a list. */}
      <Stack.Screen name="revealed" options={{ ...(hasRail && sheetRoute), animation: "fade" }} />
    </Stack>
  );
}
