import { Redirect } from "expo-router";
import { View } from "react-native";
import { useI18n } from "@/i18n";
import { model, usePreferences } from "@/model";
import { BackHeader } from "@/ui/Header";
import { Joined } from "@/ui/Joined";
import { RadioRow } from "@/ui/Row";
import { Screen } from "@/ui/Screen";
import { SheetScreen, useCloseSheet } from "@/ui/sheet";
import { useRoom } from "@/ui/theme";
import { PREFERENCES, type PreferenceName, usePreferenceWords } from "./preferences";

/** In a sheet the choice also closes it. Next to the list the page stays. */
function Choices({ name }: { readonly name: PreferenceName }) {
  const { t } = useI18n();
  const chosen = usePreferences()[name];
  const words = usePreferenceWords();
  const close = useCloseSheet();
  return (
    <View role="radiogroup" aria-label={t(`account.preferences.${name}`)}>
      <Joined>
        {PREFERENCES[name].map((value) => (
          <RadioRow
            key={value}
            title={words(value)}
            chosen={value === chosen}
            onChoose={() => {
              model.account.setPreferences({ [name]: value });
              close();
            }}
          />
        ))}
      </Joined>
    </View>
  );
}

const isPreference = (name: string): name is PreferenceName => name in PREFERENCES;

export function PreferenceScreen({ name }: { readonly name: string }) {
  const { t } = useI18n();
  const { isWide } = useRoom();
  if (!isPreference(name)) return <Redirect href="/account" />;
  const title = t(`account.preferences.${name}`);
  if (isWide)
    return (
      <Screen header={<BackHeader title={title} />}>
        <Choices name={name} />
      </Screen>
    );
  return (
    <SheetScreen fallback="/account" title={title}>
      <Choices name={name} />
    </SheetScreen>
  );
}
