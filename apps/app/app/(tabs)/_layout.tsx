import { useRouter } from "expo-router";
import { Tabs } from "expo-router/js-tabs";
import { useListsInShell } from "@/shell/ListRoute";
import { usePlaces } from "@/shell/Shell";
import { useSection } from "@/shell/sections";
import { TabBar } from "@/ui/TabBar";
import { useColours } from "@/ui/theme";

export const unstable_settings = { anchor: "market" };

/** Under the lists of a phone. */
function Bar() {
  const router = useRouter();
  const section = useSection();
  const isInShell = useListsInShell();
  const places = usePlaces(section, (href) => router.navigate(href));
  return isInShell ? null : <TabBar tabs={places} />;
}

const renderBar = () => <Bar />;

/** Market and My offers share one place in the bar, and each keeps its scroll position. */
export default function TabsLayout() {
  const colours = useColours();
  return (
    <Tabs
      backBehavior="initialRoute"
      screenOptions={{ headerShown: false, animation: "none", sceneStyle: { backgroundColor: colours.page } }}
      tabBar={renderBar}
    >
      <Tabs.Screen name="market" />
      <Tabs.Screen name="my-offers" />
      <Tabs.Screen name="chats" />
      <Tabs.Screen name="people" />
    </Tabs>
  );
}
