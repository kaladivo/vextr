import { useFonts } from "expo-font";
import { DarkTheme, DefaultTheme, SplashScreen, Stack, ThemeProvider as NavigationTheme } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useState } from "react";
import { Appearance, Platform, StyleSheet, useColorScheme, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { I18nProvider, useI18n } from "@/i18n";
import { usePreferences, useSession, useStatus } from "@/model";
import { BlockedScreen } from "@/shell/BlockedScreen";
import { keepAppearance, lastAppearance } from "@/shell/lastAppearance";
import { useComeBack } from "@/shell/useComeBack";
import { useLoadPages } from "@/shell/loadPages";
import { useNewVersion } from "@/shell/newVersion";
import { useNotices } from "@/shell/notices";
import { Opening } from "@/shell/Opening";
import { SafeArea } from "@/shell/SafeArea";
import { Shell } from "@/shell/Shell";
import { usePageStyle } from "@/shell/usePageStyle";
import { fontFiles } from "@/ui/theme/fontFiles";
import { KeyboardProvider } from "@/ui/keyboard";
import { PageShown } from "@/ui/Screen";
import { PortalHost } from "@/ui/sheet";
import { sheetRoute } from "@/ui/sheet/route";
import { ThemeProvider, useColours, useMode, useRoom } from "@/ui/theme";
import { Tooltips } from "@/ui/Tooltips";

/** A page that was opened by a link has the market below it. */
export const unstable_settings = { anchor: "(tabs)" };

void SplashScreen.preventAutoHideAsync();

/** A page that does not report itself must not stay hidden. */
const LONGEST_WAIT = 1000;

export default function RootLayout() {
  const { appearance: chosen, language } = usePreferences();
  const system = useColorScheme();
  const [hasFonts, fontError] = useFonts(fontFiles);
  const { blocked } = useStatus();
  const isOpening = useSession().state === "opening";
  const appearance = isOpening ? lastAppearance() : chosen;
  const isReady = (hasFonts || fontError !== null) && (!isOpening || blocked !== null);

  const [isShown, setIsShown] = useState(false);
  const show = useCallback(() => setIsShown(true), []);

  useEffect(() => {
    if (!isReady) return;
    const timer = setTimeout(show, LONGEST_WAIT);
    return () => clearTimeout(timer);
  }, [isReady, show]);
  useEffect(() => {
    if (isShown) void SplashScreen.hideAsync();
  }, [isShown]);

  useEffect(() => {
    if (!isOpening) keepAppearance(chosen);
  }, [chosen, isOpening]);
  // The system bars, the keyboard and the pages of the system follow the choice, too.
  useEffect(() => {
    if (Platform.OS !== "web") Appearance.setColorScheme(appearance === "system" ? "unspecified" : appearance);
  }, [appearance]);

  const mode = appearance === "system" ? (system === "dark" ? "dark" : "light") : appearance;
  return (
    <GestureHandlerRootView style={styles.app}>
      <I18nProvider language={language}>
        <ThemeProvider mode={mode}>
          <StatusBar style={mode === "dark" ? "light" : "dark"} />
          <SafeArea>
            <KeyboardProvider>
              <PortalHost>
                <PageShown value={show}>
                  {isReady && (blocked ? <BlockedScreen reason={blocked} /> : <Navigator />)}
                </PageShown>
              </PortalHost>
              {(!isReady || !isShown) && (
                <View style={StyleSheet.absoluteFill}>
                  <Opening />
                </View>
              )}
            </KeyboardProvider>
          </SafeArea>
          <Tooltips />
        </ThemeProvider>
      </I18nProvider>
    </GestureHandlerRootView>
  );
}

/** The route the app opens with, and where it goes when a page is not for this moment. */
const starts = { opening: "welcome", none: "welcome", restoring: "restore/progress", rules: "rules", ready: "(tabs)" } as const;

/** Pages that need an account. */
const pages = [
  "account/contact",
  "account/delete",
  "account/help",
  "account/index",
  "account/install",
  "account/log-out",
  "account/me",
  "account/network/index",
  "account/network/operator",
  "account/network/server",
  "account/notifications",
  "account/privacy",
  "account/recovery-key",
  "account/safety",
  "blocked",
  "bring/code",
  "bring/contacts",
  "bring/follows",
  "bring/index",
  "bring/lookup",
  "bring/nostr",
  "bring/phone",
  "bring/qr",
  "bring/result",
  "chat/[id]",
  "club/[id]",
  "club/new",
  "connecting",
  "crowd/[id]",
  "friend/[id]",
  "friends",
  "hidden",
  "left-out",
  "my-offer/[id]/edit",
  "my-offer/[id]/index",
  "offer/[id]",
  "reset-circle",
];

const fromBelow = { animation: "slide_from_bottom" } as const;

function Navigator() {
  const { language } = useI18n();
  const mode = useMode();
  const colours = useColours();
  const { state } = useSession();
  const { isWide } = useRoom();
  const start = starts[state];
  /** A sheet that takes the place of the detail next to a list. */
  const paneRoute = isWide ? {} : sheetRoute;
  usePageStyle(language);
  useNotices();
  useLoadPages();
  useComeBack();
  useNewVersion();
  const base = mode === "dark" ? DarkTheme : DefaultTheme;
  const theme = {
    ...base,
    colors: { ...base.colors, background: colours.page, card: colours.page, text: colours.ink, primary: colours.ink },
  };
  return (
    <NavigationTheme value={theme}>
      <Shell>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colours.page },
            // iOS takes it from here instead of from StatusBar.
            ...(Platform.OS === "ios" && { statusBarStyle: mode === "dark" ? "light" : "dark" }),
          }}
        >
          <Stack.Protected guard={state === "ready"} redirectTo={start}>
            <Stack.Screen name="(tabs)" options={{ animation: "fade" }} />
            {pages.map((name) => (
              <Stack.Screen key={name} name={name} />
            ))}
            <Stack.Screen name="new-offer" options={fromBelow} />
            <Stack.Screen name="filters" options={paneRoute} />
            <Stack.Screen name="account/preference/[name]" options={paneRoute} />
            <Stack.Screen name="account/network/add" options={sheetRoute} />
            <Stack.Screen name="account/network/directories" options={sheetRoute} />
          </Stack.Protected>
          <Stack.Protected guard={state === "none"} redirectTo={start}>
            <Stack.Screen name="welcome" options={{ animation: "fade" }} />
            <Stack.Screen name="restore/index" />
          </Stack.Protected>
          <Stack.Protected guard={state === "restoring"} redirectTo={start}>
            <Stack.Screen name="restore/progress" />
          </Stack.Protected>
          <Stack.Protected guard={state === "rules"} redirectTo={start}>
            <Stack.Screen name="rules" options={{ animation: "fade" }} />
          </Stack.Protected>
          <Stack.Screen name="invite" options={isWide ? sheetRoute : fromBelow} />
        </Stack>
      </Shell>
    </NavigationTheme>
  );
}

const styles = StyleSheet.create({ app: { flex: 1 } });
