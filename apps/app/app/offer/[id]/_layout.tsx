import { Stack } from "expo-router";
import { sheetRoute } from "@/ui/sheet/route";
import { useColours } from "@/ui/theme";

export const unstable_settings = { anchor: "index" };

/** The request is a sheet over its offer, also when a link opens it. */
export default function OfferLayout() {
  const colours = useColours();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colours.page } }}>
      <Stack.Screen name="photos" options={{ animation: "fade" }} />
      <Stack.Screen name="request" options={sheetRoute} />
    </Stack>
  );
}
